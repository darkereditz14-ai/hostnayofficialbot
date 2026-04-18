import { prisma } from '../../database/client';
import { getHostingProvider } from '../../providers/hosting';
import { createLogger } from '../../logging';
import { env } from '../../config';

const log = createLogger('hosting-service');

export async function provisionService(
  orderId: string,
  staffId: string,
): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { plan: true, user: true },
  });
  if (!order) throw new Error('Order not found');

  const provider = getHostingProvider(order.provider);

  log.info(`Provisioning service for order ${order.orderId} via ${provider.name}`);

  const result = await provider.createService({
    userId: order.userId,
    planName: order.planName,
    cpu: order.plan?.cpuCores ?? undefined,
    ram: order.plan?.ramMb ?? undefined,
    disk: order.plan?.diskGb ?? undefined,
  });

  // Create service record
  const expiresAt = new Date();
  expiresAt.setMonth(expiresAt.getMonth() + 1);

  const service = await prisma.service.create({
    data: {
      userId: order.user.id,
      planId: order.planId ?? undefined,
      planName: order.planName,
      category: order.category,
      provider: order.provider,
      providerServerId: result.providerId,
      providerNode: result.node,
      billingCycle: order.billingCycle,
      amount: order.finalAmount,
      currency: order.currency,
      expiresAt,
      ipAddress: result.ipAddress,
      hostname: result.hostname,
    },
  });

  // Link order to service
  await prisma.order.update({
    where: { id: orderId },
    data: { serviceId: service.id, status: 'ACTIVE' },
  });

  // Log lifecycle event
  await prisma.serviceLifecycleHistory.create({
    data: {
      serviceId: service.id,
      action: 'PROVISIONED',
      performedBy: staffId,
    },
  });

  log.info(`Service ${service.serviceId} provisioned successfully`);
}

export async function performServiceAction(
  serviceId: string,
  action: 'start' | 'stop' | 'restart' | 'suspend' | 'unsuspend' | 'terminate',
  performedBy: string,
  reason?: string,
): Promise<void> {
  const service = await prisma.service.findUnique({ where: { id: serviceId } });
  if (!service?.providerServerId) throw new Error('Service not found or no provider ID');

  const provider = getHostingProvider(service.provider);

  switch (action) {
    case 'start': await provider.startService(service.providerServerId); break;
    case 'stop': await provider.stopService(service.providerServerId); break;
    case 'restart': await provider.restartService(service.providerServerId); break;
    case 'suspend':
      await provider.suspendService(service.providerServerId);
      await prisma.service.update({
        where: { id: serviceId },
        data: { status: 'SUSPENDED', suspendedAt: new Date(), suspensionReason: reason },
      });
      break;
    case 'unsuspend':
      await provider.unsuspendService(service.providerServerId);
      await prisma.service.update({
        where: { id: serviceId },
        data: { status: 'ACTIVE', suspendedAt: null, suspensionReason: null },
      });
      break;
    case 'terminate':
      await provider.terminateService(service.providerServerId);
      await prisma.service.update({
        where: { id: serviceId },
        data: { status: 'TERMINATED' },
      });
      break;
  }

  await prisma.serviceLifecycleHistory.create({
    data: {
      serviceId,
      action: action.toUpperCase(),
      performedBy,
      reason,
    },
  });

  log.info(`Service ${service.serviceId} action=${action} by ${performedBy}`);
}

export async function renewService(
  serviceId: string,
  performedBy: string,
): Promise<void> {
  const service = await prisma.service.findUnique({ where: { id: serviceId } });
  if (!service) throw new Error('Service not found');

  const newExpiry = new Date(service.expiresAt);
  newExpiry.setMonth(newExpiry.getMonth() + 1);

  await prisma.service.update({
    where: { id: serviceId },
    data: {
      expiresAt: newExpiry,
      status: 'ACTIVE',
      suspendedAt: null,
      reminderSent: false,
    },
  });

  if (service.providerServerId && service.status === 'SUSPENDED') {
    const provider = getHostingProvider(service.provider);
    await provider.unsuspendService(service.providerServerId).catch(() => {});
  }

  await prisma.serviceLifecycleHistory.create({
    data: { serviceId, action: 'RENEWED', performedBy },
  });
}

export async function getServicesExpiringSoon(days: number): Promise<any[]> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() + days);

  return prisma.service.findMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { lte: cutoff },
      reminderSent: false,
    },
    include: { user: true, plan: true },
  });
}
