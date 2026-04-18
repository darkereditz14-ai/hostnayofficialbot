import 'dotenv/config';
import { join } from 'path';
import { HoshnayClient } from '../core/client';
import { loadSlashCommands } from '../core/command-handler';
import { connectDatabase } from '../database/client';
import { createLogger } from '../logging';

const log = createLogger('deploy-commands');

async function main() {
  log.info('Connecting to database...');
  await connectDatabase();

  const client = new HoshnayClient();
  const commandsDir = join(__dirname, '..', 'commands');
  await loadSlashCommands(client, commandsDir);

  log.info(`Deploying ${client.slashCommands.size} commands...`);
  await client.deployCommands();
  log.info('Done!');
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
