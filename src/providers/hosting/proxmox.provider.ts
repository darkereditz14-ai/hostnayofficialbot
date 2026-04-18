import { IHostingProvider, CreateServiceParams, ProviderServiceResult, ServiceStatus, ServiceUsage, NodeStatus } from '../../types';
import { env } from '../../config';
import { createLogger } from '../../logging';

const log = createLogger('provider:proxmox');

export class ProxmoxProvider implements IHostingProvider {
  name = 'Proxmox';
  private baseUrl: string;
  private tokenId: string;
  private tokenSecret: string;

  constructor() {
    this.baseUrl = env.PROXMOX_HOST ?? '';
    this.tokenId = env.PROXMOX_TOKEN_ID ?? '';
    this.tokenSecret = env.PROXMOX_TOKEN_SECRET ?? '';
  }

  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api2/json${path}`, {
      method,
      headers: {
        'Authorization': `PVEAPIToken=${this.tokenId}=${this.tokenSecret}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      throw new Error(`Proxmox API error ${res.status}: ${res.statusText}`);
    }

    const json = await res.json() as any;
    return json.data as T;
  }

  async createService(params: CreateServiceParams): Promise<ProviderServiceResult> {
    const vmId = Math.floor(100 + Math.random() * 9000);
    const node = params.location ?? 'pve';

    await this.request(`/nodes/${node}/qemu`, 'POST', {
      vmid: vmId,
      name: `svc-${params.userId}-${Date.now()}`,
      cores: Math.ceil(params.cpu ?? 2),
      memory: params.ram ?? 2048,
      scsihw: 'virtio-scsi-single',
      net0: 'virtio,bridge=vmbr0',
    });

    return { providerId: String(vmId), node };
  }

  async startService(serverId: string): Promise<void> {
    await this.request(`/nodes/pve/qemu/${serverId}/status/start`, 'POST');
  }

  async stopService(serverId: string): Promise<void> {
    await this.request(`/nodes/pve/qemu/${serverId}/status/stop`, 'POST');
  }

  async restartService(serverId: string): Promise<void> {
    await this.request(`/nodes/pve/qemu/${serverId}/status/reboot`, 'POST');
  }

  async suspendService(serverId: string): Promise<void> {
    await this.request(`/nodes/pve/qemu/${serverId}/status/suspend`, 'POST');
  }

  async unsuspendService(serverId: string): Promise<void> {
    await this.startService(serverId);
  }

  async terminateService(serverId: string): Promise<void> {
    await this.stopService(serverId);
    await new Promise((r) => setTimeout(r, 2000));
    await this.request(`/nodes/pve/qemu/${serverId}`, 'DELETE');
  }

  async getServiceStatus(serverId: string): Promise<ServiceStatus> {
    try {
      const data = await this.request<any>(`/nodes/pve/qemu/${serverId}/status/current`);
      return { state: data.status === 'running' ? 'running' : 'stopped', uptimeSeconds: data.uptime };
    } catch {
      return { state: 'unknown' };
    }
  }

  async getServiceUsage(serverId: string): Promise<ServiceUsage> {
    try {
      const data = await this.request<any>(`/nodes/pve/qemu/${serverId}/status/current`);
      return {
        cpuPercent: data.cpu * 100,
        ramMb: data.mem / (1024 * 1024),
        diskMb: data.disk / (1024 * 1024),
        networkInMb: data.netin / (1024 * 1024),
        networkOutMb: data.netout / (1024 * 1024),
      };
    } catch {
      return {};
    }
  }

  async getNodeStatus(): Promise<NodeStatus[]> {
    const data = await this.request<any[]>('/nodes');
    return data.map((node: any) => ({
      name: node.node,
      online: node.status === 'online',
      cpuPercent: node.cpu * 100,
      ramPercent: (node.mem / node.maxmem) * 100,
    }));
  }
}
