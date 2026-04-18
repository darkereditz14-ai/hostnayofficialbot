import { Events, Interaction } from 'discord.js';
import { HoshnayClient } from '../core/client';
import { handleInteraction } from '../core/component-handler';

export default {
  name: Events.InteractionCreate,
  async execute(interaction: Interaction) {
    const client = interaction.client as HoshnayClient;
    await handleInteraction(interaction, client);
  },
};
