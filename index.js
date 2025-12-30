import 'dotenv/config';
import fs from 'fs';
import { 
    Client, 
    GatewayIntentBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    Events,
    PermissionFlagsBits,
    SlashCommandBuilder,
    REST,
    Routes,
    ChannelSelectMenuBuilder,
    RoleSelectMenuBuilder
} from 'discord.js';

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages]
});

// --- DATA PERSISTENCE ---
const SETTINGS_FILE = './guildSettings.json';
let guildSettings = {};
if (fs.existsSync(SETTINGS_FILE)) guildSettings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));

function saveSettings() {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(guildSettings, null, 4));
}

const commands = [
    new SlashCommandBuilder()
        .setName('setup')
        .setDescription('Open the Master Configuration Dashboard')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
].map(command => command.toJSON());

client.once(Events.ClientReady, async () => {
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
    await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
    console.log(`✅ System Aesthetic Online: ${client.user.tag}`);
});

const backBtn = new ButtonBuilder().setCustomId('nav_home').setLabel('⬅️ Back').setStyle(ButtonStyle.Secondary);

client.on(Events.InteractionCreate, async (interaction) => {
    const { guildId, customId, guild } = interaction;
    if (!guildSettings[guildId]) guildSettings[guildId] = {};
    let settings = guildSettings[guildId];

    if (interaction.isChatInputCommand() && interaction.commandName === 'setup') {
        const homeEmbed = new EmbedBuilder()
            .setTitle('⚙️ Server Control Hub')
            .setDescription('Manage security, roles, and greetings.')
            .setColor(0x5865F2);

        const homeRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('nav_verify').setLabel('Verification').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('nav_appeal').setLabel('Appeals').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId('nav_logs').setLabel('Welcome & Logs').setStyle(ButtonStyle.Secondary)
        );

        return interaction.reply({ embeds: [homeEmbed], components: [homeRow], ephemeral: true });
    }

    if (interaction.isButton()) {
        if (customId === 'nav_home') {
            const homeEmbed = new EmbedBuilder().setTitle('⚙️ Server Control Hub').setColor(0x5865F2);
            const homeRow = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('nav_verify').setLabel('Verification').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('nav_appeal').setLabel('Appeals').setStyle(ButtonStyle.Danger),
                new ButtonBuilder().setCustomId('nav_logs').setLabel('Welcome & Logs').setStyle(ButtonStyle.Secondary)
            );
            return interaction.update({ embeds: [homeEmbed], components: [homeRow] });
        }

        if (customId === 'nav_verify') {
            const embed = new EmbedBuilder().setTitle('🔒 Verification Settings').setColor(0x2ecc71);
            const r1 = new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('set_v_chan').setPlaceholder('1. Select Channel'));
            const r2 = new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId('set_m_role').setPlaceholder('2. Set Member Role'));
            const r3 = new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId('set_v_role').setPlaceholder('3. Set Verified Role'));
            const r4 = new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId('set_u_role').setPlaceholder('4. Set Unverified Role (Optional)'));
            return interaction.update({ embeds: [embed], components: [r1, r2, r3, r4, new ActionRowBuilder().addComponents(backBtn)] });
        }

        if (customId === 'nav_appeal') {
            const embed = new EmbedBuilder().setTitle('🛡️ Appeal Settings').setColor(0xe74c3c);
            const r1 = new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('set_a_chan').setPlaceholder('Select Channel'));
            const r2 = new ActionRowBuilder().addComponents(new RoleSelectMenuBuilder().setCustomId('set_q_role').setPlaceholder('Select Quarantined Role'));
            return interaction.update({ embeds: [embed], components: [r1, r2, new ActionRowBuilder().addComponents(backBtn)] });
        }

        if (customId === 'nav_logs') {
            const embed = new EmbedBuilder().setTitle('👋 Welcome & Logs').setColor(0x3498db);
            const r1 = new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('set_w_chan').setPlaceholder('Select Welcome Channel'));
            const r2 = new ActionRowBuilder().addComponents(new ChannelSelectMenuBuilder().setCustomId('set_l_chan').setPlaceholder('Select Log Channel'));
            return interaction.update({ embeds: [embed], components: [r1, r2, new ActionRowBuilder().addComponents(backBtn)] });
        }

        const member = await guild.members.fetch(interaction.user.id);

        if (customId === 'verify_btn') {
            if (!settings.memberRoleId || !settings.verifyRoleId) return interaction.reply({ content: '❌ Config missing.', ephemeral: true });
            await member.roles.add([settings.memberRoleId, settings.verifyRoleId]);
            if (settings.unverifiedRoleId) await member.roles.remove(settings.unverifiedRoleId).catch(() => {});
            return interaction.reply({ content: '✅ **Verified!** Roles assigned.', ephemeral: true });
        }

        if (customId === 'appeal_btn') {
            if (!member.roles.cache.has(settings.quarantineRoleId)) return interaction.reply({ content: '❌ No quarantine role.', ephemeral: true });
            await member.roles.remove(settings.quarantineRoleId);
            await member.roles.add([settings.memberRoleId, settings.verifyRoleId]);
            return interaction.reply({ content: '🛡️ **Appeal Accepted!** Access restored.', ephemeral: true });
        }
    }

    if (interaction.isAnySelectMenu()) {
        const val = interaction.values[0];
        await interaction.deferUpdate();

        if (customId === 'set_v_chan') {
            settings.verifyChannelId = val;
            const chan = guild.channels.cache.get(val);
            const vEmbed = new EmbedBuilder().setTitle('🔒 Verification').setDescription('Click below to verify.').setColor(0x2ecc71);
            const vRow = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('verify_btn').setLabel('Verify ✅').setStyle(ButtonStyle.Success));
            await chan.send({ embeds: [vEmbed], components: [vRow] });
        }

        if (customId === 'set_a_chan') {
            settings.appealChannelId = val;
            const chan = guild.channels.cache.get(val);
            const aEmbed = new EmbedBuilder()
                .setTitle('🛡️ Appeal Portal')
                .setDescription('If you believe you were quarantined unfairly, submit an appeal below.')
                .setColor(0xe74c3c)
                .setImage('https://i.pinimg.com/736x/66/68/dd/6668ddad68b2ca0a5bf4fbe0c245d2f4.jpg'); // NEW APPEAL IMAGE
            const aRow = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('appeal_btn').setLabel('Submit Appeal').setStyle(ButtonStyle.Danger));
            await chan.send({ embeds: [aEmbed], components: [aRow] });
        }

        if (customId === 'set_m_role') settings.memberRoleId = val;
        if (customId === 'set_v_role') settings.verifyRoleId = val;
        if (customId === 'set_u_role') settings.unverifiedRoleId = val || null;
        if (customId === 'set_q_role') settings.quarantineRoleId = val;
        if (customId === 'set_w_chan') settings.welcomeChannelId = val;
        if (customId === 'set_l_chan') settings.logChannelId = val;

        saveSettings();
    }
});

// --- UPDATED WELCOME SYSTEM ---
client.on(Events.GuildMemberAdd, async (member) => {
    const settings = guildSettings[member.guild.id];
    if (!settings || !settings.welcomeChannelId) return;

    const welcomeChan = member.guild.channels.cache.get(settings.welcomeChannelId);
    if (!welcomeChan) return;

    const welcomeEmbed = new EmbedBuilder()
        .setTitle(`✨ Welcome to ${member.guild.name}!`)
        .setDescription(`Hello <@${member.id}>! We are glad to have you here.`)
        .setColor(0x3498db)
        .addFields(
            { name: '👤 User', value: `${member.user.tag}`, inline: true },
            { name: '🔢 Member Count', value: `${member.guild.memberCount}`, inline: true }
        )
        .setImage('https://i.pinimg.com/736x/a9/eb/a3/a9eba3be002462632df36598cf737e53.jpg') // NEW WELCOME IMAGE
        .setTimestamp();

    await welcomeChan.send({ embeds: [welcomeEmbed] });

    if (settings.unverifiedRoleId) {
        await member.roles.add(settings.unverifiedRoleId).catch(() => {});
    }
});

client.login(process.env.DISCORD_TOKEN);