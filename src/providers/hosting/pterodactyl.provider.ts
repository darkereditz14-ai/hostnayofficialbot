import { IHostingProvider, CreateServiceParams, ProviderServiceResult, ServiceStatus, ServiceUsage, NodeStatus } from '../../types';
import { env } from '../../config';
import { createLogger } from '../../logging';

const log = createLogger('provider:pterodactyl');

export class PterodactylProvider implements IHostingProvider {
  name = 'Pterodactyl';
  private baseUrl: string;
  private apiKey: string;

  constructor() {
    this.baseUrl = env.PTERO_URL ?? '';
    this.apiKey = env.PTERO_API_KEY ?? '';
  }

  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api/application${path}`, {
      method,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new Error(`Pterodactyl API error ${res.status}: ${text}`);
    }

    if (res.status === 204) return null as T;
    return res.json() as T;
  }

  async createService(params: CreateServiceParams): Promise<ProviderServiceResult> {
    // Creates a server on Pterodactyl
    // Customize egg/nest IDs based on plan
    const server = await this.request<any>('/servers', 'POST', {
      name: `${params.userId}-${Date.now()}`,
      user: 1, // Admin user ID — map to actual Pterodactyl user later
      egg: 1,
      docker_image: 'ghcr.io/pterodactyl/yolks:java_17',
      startup: '{{STARTUP}}',
      limits: {
        memory: params.ram ?? 1024,
        swap: 0,
        disk: (params.disk ?? 10) * 1024,
        io: 500,
        cpu: (params.cpu ?? 100) * 100,
      },
      environment: {},
      feature_limits: { databases: 1, allocations: 1, backups: 2 },
    });

    return {
      providerId: String(server.attributes.id),
      node: server.attributes.node?.toString(),
    };
  }

  async startService(serverId: string): Promise<void> {
    await this.request(`/servers/${serverId}/power`, 'POST', { signal: 'start' });
  }

  async stopService(serverId: string): Promise<void> {
    await this.request(`/servers/${serverId}/power`, 'POST', { signal: 'stop' });
  }

  async restartService(serverId: string): Promise<void> {
    await this.request(`/servers/${serverId}/power`, 'POST', { signal: 'restart' });
  }

  async suspendService(serverId: string): Promise<void> {
    await this.request(`/servers/${serverId}/suspend`, 'POST');
  }

  async unsuspendService(serverId: string): Promise<void> {
    await this.request(`/servers/${serverId}/unsuspend`, 'POST');
  }

  async terminateService(serverId: string): Promise<void> {
    await this.request(`/servers/${serverId}`, 'DELETE');
  }

  async getServiceStatus(serverId: string): Promise<ServiceStatus> {
    try {
      const data = await this.request<any>(`/servers/${serverId}`);
      const suspended = data.attributes.suspended;
      return { state: suspended ? 'suspended' : 'running' };
    } catch {
      return { state: 'unknown' };
    }
  }

  async getServiceUsage(serverId: string): Promise<ServiceUsage> {
    try {
      const data = await this.request<any>(`/servers/${serverId}/resources`);
      const r = data.attributes.resources;
      return {
        cpuPercent: r.cpu_absolute,
        ramMb: r.memory_bytes / (1024 * 1024),
        diskMb: r.disk_bytes / (1024 * 1024),
        networkInMb: r.network_rx_bytes / (1024 * 1024),
        networkOutMb: r.network_tx_bytes / (1024 * 1024),
      };
    } catch {
      return {};
    }
  }

  async createBackup(serverId: string): Promise<void> {
    await this.request(`/servers/${serverId}/backups`, 'POST');
  }

  async getNodeStatus(): Promise<NodeStatus[]> {
    const data = await this.request<any>('/nodes');
    return data.data.map((node: any) => ({
      name: node.attributes.name,
      online: !node.attributes.maintenance_mode,
      cpuPercent: undefined,
      ramPercent: undefined,
    }));
  }
}
