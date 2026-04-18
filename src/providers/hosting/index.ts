import { IHostingProvider } from '../../types';
import { PterodactylProvider } from './pterodactyl.provider';
import { ProxmoxProvider } from './proxmox.provider';

const providers = new Map<string, IHostingProvider>();

export function getHostingProvider(type: string): IHostingProvider {
  if (!providers.has(type)) {
    switch (type.toUpperCase()) {
      case 'PTERODACTYL':
        providers.set(type, new PterodactylProvider());
        break;
      case 'PROXMOX':
        providers.set(type, new ProxmoxProvider());
        break;
      default:
        throw new Error(`Unknown hosting provider: ${type}`);
    }
  }
  return providers.get(type)!;
}

export { PterodactylProvider } from './pterodactyl.provider';
export { ProxmoxProvider } from './proxmox.provider';
