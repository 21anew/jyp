'use strict';

const {
  Client,
  GatewayIntentBits,
  Partials,
  PermissionsBitField,
  EmbedBuilder,
  ChannelType,
} = require('discord.js');
const fs = require('fs');
const path = require('path');

const requiredEnvVars = [
  'BOT_TOKEN',
  'VERIFIED_ROLE_ID',
  'UNVERIFIED_ROLE_ID',
  'WELCOME_CHANNEL_ID',
  'GIF_URL',
  'LOG_CHANNEL_ID',
  'STARTUP_GIF_URL',
];

const missingEnv = requiredEnvVars.filter((key) => !process.env[key]);
if (missingEnv.length) {
  console.error(
    `[CONFIG] Missing required environment variables: ${missingEnv.join(', ')}`,
  );
  process.exit(1);
}

const sanitizePrefix = (rawPrefix) => {
  if (!rawPrefix) return '!';
  const trimmed = rawPrefix.trim();
  // Handle common .env formats like PREFIX="!" or PREFIX='!'.
  return trimmed.replace(/^['"]|['"]$/g, '') || '!';
};

const sanitizeEnvValue = (rawValue) => {
  if (!rawValue) return '';
  const trimmed = rawValue.trim();
  return trimmed.replace(/^['"]|['"]$/g, '');
};

const DEFAULT_VANGUARDS = ['1454184928743919760', '880161668120842260'];
const ERROR_EMOJI = '<:no:1471575808966525097>';
const SUCCESS_EMOJI = '<a:1433106811980087368:1471277020582515025>';

const CONFIG = {
  token: process.env.BOT_TOKEN,
  prefix: sanitizePrefix(process.env.PREFIX),
  prefixes: ['!', '21!', 'dkn!', 'col!'],
  verifiedRoleId: process.env.VERIFIED_ROLE_ID,
  unverifiedRoleId: process.env.UNVERIFIED_ROLE_ID,
  welcomeChannelId: process.env.WELCOME_CHANNEL_ID,
  welcomeEmoji: sanitizeEnvValue(process.env.WELCOME_EMOJI),
  gifUrl: sanitizeEnvValue(process.env.GIF_URL),
  readyGifUrl: sanitizeEnvValue(process.env.READY_GIF_URL),
  logChannelId: sanitizeEnvValue(process.env.LOG_CHANNEL_ID) || '1471529529792004278',
  startupGifUrl: sanitizeEnvValue(process.env.STARTUP_GIF_URL),
};

const VANGUARDS_FILE = path.join(__dirname, '..', 'vanguards.json');
const LEGACY_MASTERS_FILE = path.join(__dirname, '..', 'masters.json');
const loadVanguards = () => {
  try {
    if (!fs.existsSync(VANGUARDS_FILE) && fs.existsSync(LEGACY_MASTERS_FILE)) {
      const legacyRaw = fs.readFileSync(LEGACY_MASTERS_FILE, 'utf-8');
      const legacyData = JSON.parse(legacyRaw);
      if (Array.isArray(legacyData) && legacyData.every((id) => typeof id === 'string')) {
        fs.writeFileSync(VANGUARDS_FILE, JSON.stringify(legacyData, null, 2), 'utf-8');
        return legacyData;
      }
    }
    if (!fs.existsSync(VANGUARDS_FILE)) {
      return [...DEFAULT_VANGUARDS];
    }
    const raw = fs.readFileSync(VANGUARDS_FILE, 'utf-8');
    const data = JSON.parse(raw);
    if (Array.isArray(data) && data.every((id) => typeof id === 'string')) {
      return data;
    }
  } catch (err) {
    console.error('[VANGUARDS] Failed to load vanguards.json', err);
  }
  return [...DEFAULT_VANGUARDS];
};

const saveVanguards = (vanguards) => {
  try {
    fs.writeFileSync(VANGUARDS_FILE, JSON.stringify(vanguards, null, 2), 'utf-8');
  } catch (err) {
    console.error('[VANGUARDS] Failed to save vanguards.json', err);
  }
};

CONFIG.vanguards = loadVanguards();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildModeration,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.GuildMember, Partials.User],
});

const recentVerifications = new Map();
const VERIFICATION_COOLDOWN_MS = 10000;
const welcomeSent = new Map();
const WELCOME_COOLDOWN_MS = 60000;
let startupNotified = false;

const getLogChannel = (guild) => {
  if (!guild) return null;
  const channel = guild.channels.cache.get(CONFIG.logChannelId);
  if (!channel || channel.type !== ChannelType.GuildText) return null;
  return channel;
};

const sendLogEmbed = async (guild, embed, content = '') => {
  const channel = getLogChannel(guild);
  if (!channel) return;
  await channel.send({ content, embeds: [embed] }).catch(() => {});
};

const trimText = (value, max = 1000) => {
  if (!value) return 'None';
  if (value.length <= max) return value;
  return `${value.slice(0, max - 3)}...`;
};

const replyEmbed = async (message, description, color = 0x2b90d9, embedExtras = {}) => {
  const embed = new EmbedBuilder()
    .setColor(color)
    .setDescription(description)
    .setTimestamp();
  if (embedExtras.image) {
    embed.setImage(embedExtras.image);
  }
  if (embedExtras.title) {
    embed.setTitle(embedExtras.title);
  }
  return message.reply({ embeds: [embed] });
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

client.once('ready', () => {
  console.log(`[READY] Logged in as ${client.user.tag}`);
  console.log(`[CONFIG] Command prefixes: ${CONFIG.prefixes.join(', ')}`);
  console.log(`[CONFIG] Vanguards: ${CONFIG.vanguards.join(', ')}`);
  client.user.setPresence({
    status: 'dnd',
    activities: [{ name: 'I only obey 21 and Col', type: 4 }],
  });

  if (startupNotified) return;
  startupNotified = true;

  const startupChannel = client.channels.cache.get(CONFIG.logChannelId);
  if (startupChannel && startupChannel.type === ChannelType.GuildText) {
    const mentions = CONFIG.vanguards.map((id) => `<@${id}>`).join(' ');
    const startupUrl = CONFIG.startupGifUrl || CONFIG.gifUrl;
    const startupEmbed = new EmbedBuilder()
      .setColor(0x57f287)
      .setDescription(`${SUCCESS_EMOJI} Yo! I'm awake.`)
      .setImage(startupUrl)
      .setTimestamp();
    startupChannel
      .send({
        content: `${mentions}`,
        embeds: [startupEmbed],
        allowedMentions: { users: CONFIG.vanguards },
      })
      .catch(() => {});
  }
});

client.on('messageCreate', async (message) => {
  // Ignore bots and DMs.
  if (message.author.bot || !message.guild) {
    return;
  }

  // If MESSAGE CONTENT intent is disabled in the Developer Portal, content may be empty.
  if (!message.content) {
    return;
  }

  const isMention = message.mentions.has(client.user);
  const usedPrefix = CONFIG.prefixes.find((p) => message.content.startsWith(p));
  if (!usedPrefix && !isMention) {
    return;
  }

  const isMaster = CONFIG.vanguards.includes(message.author.id);
  if (!isMaster) {
    if (usedPrefix || isMention) {
      const vanguardsMention = CONFIG.vanguards.map((id) => `<@${id}>`).join(' ');
      await replyEmbed(message, `${ERROR_EMOJI} I only obey my vanguards: ${vanguardsMention}`, 0xe74c3c);
    }
    return;
  }

  if (isMention) {
    const readyText = `${SUCCESS_EMOJI} I'm ready. Use \`help\` to see commands.`;
    await replyEmbed(
      message,
      readyText,
      0x57f287,
      { image: CONFIG.readyGifUrl || CONFIG.gifUrl },
    );
    return;
  }

  if (!usedPrefix) {
    return;
  }

  const [commandName, ...rest] = message.content.slice(usedPrefix.length).trim().split(/\s+/);
  if (!commandName) {
    return;
  }

  if (commandName.toLowerCase() === 'help') {
    const helpEmbed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('LilChillWave Verification Help')
      .setDescription('A fast verification bot with logging. Use a prefix and the command name.')
      .addFields(
        {
          name: 'Prefixes',
          value: CONFIG.prefixes.map((p) => `\`${p}\``).join(' '),
          inline: false,
        },
        {
          name: 'Commands',
          value: '`verify @user` - Verify a member by mention\n' +
                 '`verify <userId>` - Verify a member by ID\n' +
                 '`help` - Show this menu\n' +
                 '`addvan @user` - Add a vanguard\n' +
                 '`removevan @user` - Remove a vanguard\n' +
                 '`dwr @user` - Move user through voice channels',
          inline: false,
        },
        {
          name: 'Requirements',
          value: 'You must have **Manage Roles**.\n' +
                 'Bot role must be above Verified/Unverified roles and the target member.',
          inline: false,
        },
        {
          name: 'Logs',
          value:
            'Member joins/leaves, role/nickname changes, message edits/deletes, channel create/delete, voice changes, bans/unbans, and `verify`.',
          inline: false,
        },
      )
      .setFooter({ text: 'Tip: Use IDs if mentions fail.' })
      .setTimestamp();

    await message.reply({ embeds: [helpEmbed] });
    return;
  }

  if (commandName.toLowerCase() === 'addvan') {
    const rawId = rest[0];
    let masterId = null;
    if (message.mentions.users.first()) {
      masterId = message.mentions.users.first().id;
    } else if (rawId && /^\d{17,20}$/.test(rawId)) {
      masterId = rawId;
    }

    if (!masterId) {
      await replyEmbed(
        message,
        `Usage: \`${CONFIG.prefixes[0]}addvan @user\` or \`${CONFIG.prefixes[0]}addvan <userId>\``,
        0xf1c40f,
      );
      return;
    }

    if (!CONFIG.vanguards.includes(masterId)) {
      CONFIG.vanguards.push(masterId);
      saveVanguards(CONFIG.vanguards);
    }
    const vanguardsMention = CONFIG.vanguards.map((id) => `<@${id}>`).join(' ');
    await replyEmbed(message, `${SUCCESS_EMOJI} Added vanguard. Current vanguards: ${vanguardsMention}`, 0x57f287);
    return;
  }

  if (commandName.toLowerCase() === 'removevan') {
    const rawId = rest[0];
    let masterId = null;
    if (message.mentions.users.first()) {
      masterId = message.mentions.users.first().id;
    } else if (rawId && /^\d{17,20}$/.test(rawId)) {
      masterId = rawId;
    }

    if (!masterId) {
      await replyEmbed(
        message,
        `Usage: \`${CONFIG.prefixes[0]}removevan @user\` or \`${CONFIG.prefixes[0]}removevan <userId>\``,
        0xf1c40f,
      );
      return;
    }

    if (CONFIG.vanguards.length === 1 && CONFIG.vanguards[0] === masterId) {
      await replyEmbed(message, `${ERROR_EMOJI} You cannot remove the last vanguard.`, 0xe74c3c);
      return;
    }

    CONFIG.vanguards = CONFIG.vanguards.filter((id) => id !== masterId);
    saveVanguards(CONFIG.vanguards);
    const vanguardsMention = CONFIG.vanguards.map((id) => `<@${id}>`).join(' ');
    await replyEmbed(message, `${SUCCESS_EMOJI} Removed vanguard. Current vanguards: ${vanguardsMention}`, 0x57f287);
    return;
  }

  if (commandName.toLowerCase() === 'dwr') {
    const isCharafiya = rest[0] && rest[0].toLowerCase() === 'charafiya';
    const args = isCharafiya ? rest.slice(1) : rest;
    const rawId = args[0];
    let targetMember = null;
    if (message.mentions.members.first()) {
      targetMember = message.mentions.members.first();
    } else if (rawId && /^\d{17,20}$/.test(rawId)) {
      targetMember = await message.guild.members.fetch(rawId).catch(() => null);
    }

    if (!targetMember) {
      await replyEmbed(
        message,
        `Usage: \`${CONFIG.prefixes[0]}dwr @user\` or \`${CONFIG.prefixes[0]}dwr charafiya @user\``,
        0xf1c40f,
      );
      return;
    }

    const botMember = message.guild.members.me;
    if (!botMember || !botMember.permissions.has(PermissionsBitField.Flags.MoveMembers)) {
      await replyEmbed(
        message,
        `${ERROR_EMOJI} I need **Move Members** permission to move users in voice.`,
        0xe74c3c,
      );
      return;
    }

    if (!targetMember.voice?.channelId) {
      await replyEmbed(
        message,
        `${ERROR_EMOJI} ${targetMember} is not in a voice channel.`,
        0xe74c3c,
      );
      return;
    }

    const originalChannelId = targetMember.voice.channelId;
    const voiceChannels = message.guild.channels.cache
      .filter((ch) => ch.type === ChannelType.GuildVoice)
      .sort((a, b) => b.position - a.position)
      .map((ch) => ch);

    if (!voiceChannels.length) {
      await replyEmbed(
        message,
        `${ERROR_EMOJI} No voice channels found.`,
        0xe74c3c,
      );
      return;
    }

    await replyEmbed(
      message,
      `${SUCCESS_EMOJI} ${targetMember} is getting a dawra charafiya.`,
      0x57f287,
    );

    const endAt = Date.now() + 30000;
    let index = 0;
    while (Date.now() < endAt) {
      if (!targetMember.voice?.channelId) {
        break;
      }
      const channel = voiceChannels[index % voiceChannels.length];
      if (targetMember.voice.channelId !== channel.id) {
        await targetMember.voice.setChannel(channel).catch(() => {});
      }
      index += 1;
      await sleep(500);
    }

    if (targetMember.voice?.channelId) {
      await targetMember.voice.setChannel(originalChannelId).catch(() => {});
    }

    const doneEmbed = new EmbedBuilder()
      .setColor(0x57f287)
      .setDescription(
        `${SUCCESS_EMOJI} Your dawra charafiya is over! Welcome back.`,
      )
      .setTimestamp();

    await message.channel.send({
      content: `${targetMember}`,
      embeds: [doneEmbed],
    });
    return;
  }

  if (commandName.toLowerCase() !== 'verify') {
    return;
  }

  try {
    // Permission gate: only users with Manage Roles can run this command.
    if (!message.member.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
      await replyEmbed(message, `${ERROR_EMOJI} You need **Manage Roles** to use this command.`, 0xe74c3c);
      return;
    }

    let targetMember = message.mentions.members.first();
    const rawId = rest[0];

    // Fallback: if member mention is not resolved from cache, fetch via user mention or raw ID.
    if (!targetMember) {
      const mentionedUser = message.mentions.users.first();
      if (mentionedUser) {
        targetMember = await message.guild.members.fetch(mentionedUser.id).catch(() => null);
      } else if (rawId && /^\d{17,20}$/.test(rawId)) {
        targetMember = await message.guild.members.fetch(rawId).catch(() => null);
      }
    }

    if (!targetMember) {
      await replyEmbed(
        message,
        `Usage: \`${CONFIG.prefixes[0]}verify @user\` or \`${CONFIG.prefixes[0]}verify <userId>\``,
        0xf1c40f,
      );
      return;
    }

    const botMember = message.guild.members.me;
    if (!botMember) {
      await replyEmbed(message, `${ERROR_EMOJI} Could not resolve the bot member in this server.`, 0xe74c3c);
      return;
    }

    // Validate role existence first so we can provide clear guidance.
    const verifiedRole = message.guild.roles.cache.get(CONFIG.verifiedRoleId);
    const unverifiedRole = message.guild.roles.cache.get(CONFIG.unverifiedRoleId);

    if (!verifiedRole) {
      await replyEmbed(message, `${ERROR_EMOJI} VERIFIED_ROLE_ID not found. Check your .env and role.`, 0xe74c3c);
      return;
    }

    if (!unverifiedRole) {
      await replyEmbed(message, `${ERROR_EMOJI} UNVERIFIED_ROLE_ID not found. Check your .env and role.`, 0xe74c3c);
      return;
    }

    // Ensure the bot can manage roles and is above both target roles in hierarchy.
    if (!botMember.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
      await replyEmbed(message, `${ERROR_EMOJI} I am missing Manage Roles permission. Grant it to the bot role.`, 0xe74c3c);
      return;
    }

    if (verifiedRole.position >= botMember.roles.highest.position) {
      await replyEmbed(message, `${ERROR_EMOJI} Verified role is above my top role. Move my role above it.`, 0xe74c3c);
      return;
    }

    if (unverifiedRole.position >= botMember.roles.highest.position) {
      await replyEmbed(message, `${ERROR_EMOJI} Unverified role is above my top role. Move my role above it.`, 0xe74c3c);
      return;
    }

    // Ensure bot can act on the specific target member.
    if (targetMember.roles.highest.position >= botMember.roles.highest.position) {
      await replyEmbed(message, `${ERROR_EMOJI} User's top role is above my top role. Move my role above theirs.`, 0xe74c3c);
      return;
    }

    // Avoid re-verifying already verified users.
    const alreadyVerified =
      targetMember.roles.cache.has(verifiedRole.id) &&
      !targetMember.roles.cache.has(unverifiedRole.id);
    if (alreadyVerified) {
      const successEmoji = CONFIG.welcomeEmoji || SUCCESS_EMOJI;
      await replyEmbed(message, `${successEmoji} ${targetMember} is already verified.`, 0xf1c40f);
      return;
    }

    // Simple cooldown per target to prevent accidental spam.
    const now = Date.now();
    const lastVerifiedAt = recentVerifications.get(targetMember.id) || 0;
    if (now - lastVerifiedAt < VERIFICATION_COOLDOWN_MS) {
      return;
    }
    recentVerifications.set(targetMember.id, now);

    // Role swap operation.
    await targetMember.roles.add(verifiedRole);
    if (targetMember.roles.cache.has(unverifiedRole.id)) {
      await targetMember.roles.remove(unverifiedRole);
    }
    const successEmoji = CONFIG.welcomeEmoji || SUCCESS_EMOJI;
    await replyEmbed(
      message,
      `${successEmoji} ${targetMember} has been verified by ${message.member}.`,
      0x57f287,
    );

    // Welcome embed in dedicated welcome channel.
    const welcomeChannel = message.guild.channels.cache.get(CONFIG.welcomeChannelId);
    if (!welcomeChannel || welcomeChannel.type !== ChannelType.GuildText) {
      console.error(
        `[WELCOME] WELCOME_CHANNEL_ID is invalid or not a text channel: ${CONFIG.welcomeChannelId}`,
      );
      await replyEmbed(
        message,
        `${ERROR_EMOJI} Verified, but I could not post in the welcome channel. Check WELCOME_CHANNEL_ID.`,
        0xf1c40f,
      );
      return;
    }

    const verifyEmbed = new EmbedBuilder()
      .setColor(0x2b90d9)
      .setTitle('Verification')
      .addFields(
        { name: 'Member', value: `${targetMember}`, inline: true },
        { name: 'By', value: `${message.member}`, inline: true },
        { name: 'Channel', value: `${message.channel}`, inline: true },
      )
      .setTimestamp();
    await sendLogEmbed(message.guild, verifyEmbed);

    // Move the verified member to the target voice channel if they're in voice.
    const moveChannelId = '1471224592185037025';
    const moveChannel = message.guild.channels.cache.get(moveChannelId);
    if (
      moveChannel &&
      moveChannel.type === ChannelType.GuildVoice &&
      targetMember.voice?.channelId &&
      targetMember.voice.channelId !== moveChannelId
    ) {
      await targetMember.voice.setChannel(moveChannel).catch(() => {});
    }

    const lastWelcomeAt = welcomeSent.get(targetMember.id) || 0;
    if (now - lastWelcomeAt < WELCOME_COOLDOWN_MS) {
      return;
    }
    welcomeSent.set(targetMember.id, now);

    await sleep(10000);
    const welcomeEmbed = new EmbedBuilder()
      .setColor(0x57f287)
      .setDescription(
        `${successEmoji} Hi there! ${targetMember} You're now part of LilChillWave - glad you're here.`,
      )
      .setImage(CONFIG.gifUrl)
      .setTimestamp();

    await welcomeChannel.send({
      content: `${targetMember}`,
      embeds: [welcomeEmbed],
      allowedMentions: { users: [targetMember.id] },
    });
  } catch (error) {
    console.error('[VERIFY_COMMAND_ERROR]', error);

    const isPermissionError =
      error &&
      (error.code === 50013 ||
        error.message?.toLowerCase().includes('missing permissions') ||
        error.message?.toLowerCase().includes('hierarchy'));

    if (isPermissionError) {
      await replyEmbed(
        message,
        `${ERROR_EMOJI} Missing permissions or role hierarchy. Ensure: Manage Roles, bot role above target roles and member, and channel permissions allow messages.`,
        0xe74c3c,
      );
      return;
    }

    await replyEmbed(
      message,
      `${ERROR_EMOJI} Something went wrong while verifying that user. Check bot logs for details.`,
      0xe74c3c,
    );
  }
});

client.on('guildMemberAdd', async (member) => {
  const joinChannelId = '1471264535129096403';
  const voiceChannelIds = [
    '1471264601038655559',
    '1471264636383920169',
    '1471279899242401953',
    '1471280203354345673',
  ];

  const joinChannel = member.guild.channels.cache.get(joinChannelId);
  if (joinChannel && joinChannel.type === ChannelType.GuildText) {
    const voiceLinks = voiceChannelIds.map((id) => `<#${id}>`).join('\n');
    const joinEmbed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle('Welcome! Join Voice Chat')
      .setDescription('Hop into a voice channel and say hi.')
      .addFields({ name: 'Voice Channels', value: voiceLinks, inline: false })
      .setTimestamp();

    await joinChannel.send({
      content: `${member}`,
      embeds: [joinEmbed],
    });
  }

  const embed = new EmbedBuilder()
    .setColor(0x57f287)
    .setTitle('Member Joined')
    .addFields(
      { name: 'Member', value: `${member.user}`, inline: true },
      { name: 'ID', value: member.id, inline: true },
    )
    .setThumbnail(member.user.displayAvatarURL({ size: 128 }))
    .setTimestamp();
  await sendLogEmbed(member.guild, embed);
});

client.on('guildMemberRemove', async (member) => {
  let action = 'Member Left';
  let executor = null;
  try {
    const audits = await member.guild.fetchAuditLogs({ type: 20, limit: 1 });
    const entry = audits.entries.first();
    if (entry && entry.target?.id === member.id) {
      action = 'Member Kicked';
      executor = entry.executor;
    }
  } catch (_) {}

  const embed = new EmbedBuilder()
    .setColor(action === 'Member Kicked' ? 0xffa500 : 0xff6b6b)
    .setTitle(action)
    .addFields(
      { name: 'Member', value: `${member.user}`, inline: true },
      { name: 'ID', value: member.id, inline: true },
      { name: 'By', value: executor ? `${executor}` : 'Unknown', inline: true },
    )
    .setTimestamp();
  await sendLogEmbed(member.guild, embed);
});

client.on('guildMemberUpdate', async (oldMember, newMember) => {
  if (oldMember.nickname !== newMember.nickname) {
    const embed = new EmbedBuilder()
      .setColor(0x8e44ad)
      .setTitle('Nickname Changed')
      .addFields(
        { name: 'Member', value: `${newMember.user}`, inline: true },
        { name: 'Before', value: oldMember.nickname || 'None', inline: true },
        { name: 'After', value: newMember.nickname || 'None', inline: true },
      )
      .setTimestamp();
    await sendLogEmbed(newMember.guild, embed);
  }

  const oldRoles = new Set(oldMember.roles.cache.keys());
  const newRoles = new Set(newMember.roles.cache.keys());
  const added = [...newRoles].filter((id) => !oldRoles.has(id));
  const removed = [...oldRoles].filter((id) => !newRoles.has(id));
  if (added.length || removed.length) {
    const addedNames = added.map((id) => `<@&${id}>`).join(', ') || 'None';
    const removedNames = removed.map((id) => `<@&${id}>`).join(', ') || 'None';
    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setTitle('Member Roles Updated')
      .addFields(
        { name: 'Member', value: `${newMember.user}`, inline: true },
        { name: 'Added', value: addedNames, inline: false },
        { name: 'Removed', value: removedNames, inline: false },
      )
      .setTimestamp();
    await sendLogEmbed(newMember.guild, embed);
  }
});

client.on('roleUpdate', async (oldRole, newRole) => {
  if (
    oldRole.name === newRole.name &&
    oldRole.color === newRole.color &&
    oldRole.permissions.bitfield === newRole.permissions.bitfield
  ) {
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle('Role Updated')
    .addFields(
      { name: 'Role', value: `<@&${newRole.id}>`, inline: true },
      { name: 'Name', value: `${oldRole.name} -> ${newRole.name}`, inline: false },
      { name: 'Color', value: `#${oldRole.color.toString(16)} -> #${newRole.color.toString(16)}`, inline: false },
    )
    .setTimestamp();
  await sendLogEmbed(newRole.guild, embed);
});

client.on('channelCreate', async (channel) => {
  const embed = new EmbedBuilder()
    .setColor(0x2ecc71)
    .setTitle('Channel Created')
    .addFields(
      { name: 'Channel', value: `${channel}`, inline: true },
      { name: 'ID', value: channel.id, inline: true },
    )
    .setTimestamp();
  await sendLogEmbed(channel.guild, embed);
});

client.on('channelDelete', async (channel) => {
  const embed = new EmbedBuilder()
    .setColor(0xe74c3c)
    .setTitle('Channel Deleted')
    .addFields(
      { name: 'Channel', value: `#${channel.name}`, inline: true },
      { name: 'ID', value: channel.id, inline: true },
    )
    .setTimestamp();
  await sendLogEmbed(channel.guild, embed);
});

client.on('voiceStateUpdate', async (oldState, newState) => {
  const member = newState.member || oldState.member;
  if (!member) return;

  const oldChannel = oldState.channel;
  const newChannel = newState.channel;
  if (oldChannel?.id === newChannel?.id) return;

  let title = 'Voice State Updated';
  let details = '';
  if (!oldChannel && newChannel) {
    title = 'Voice Joined';
    details = `Joined ${newChannel}`;
  } else if (oldChannel && !newChannel) {
    title = 'Voice Left';
    details = `Left ${oldChannel}`;
  } else {
    title = 'Voice Moved';
    details = `Moved ${oldChannel} -> ${newChannel}`;
  }

  const embed = new EmbedBuilder()
    .setColor(0x1abc9c)
    .setTitle(title)
    .addFields(
      { name: 'Member', value: `${member.user}`, inline: true },
      { name: 'Details', value: details, inline: false },
    )
    .setTimestamp();
  await sendLogEmbed(member.guild, embed);
});

client.on('guildBanAdd', async (ban) => {
  const embed = new EmbedBuilder()
    .setColor(0xc0392b)
    .setTitle('Member Banned')
    .addFields(
      { name: 'User', value: `${ban.user}`, inline: true },
      { name: 'ID', value: ban.user.id, inline: true },
    )
    .setTimestamp();
  await sendLogEmbed(ban.guild, embed);
});

client.on('guildBanRemove', async (ban) => {
  const embed = new EmbedBuilder()
    .setColor(0x27ae60)
    .setTitle('Member Unbanned')
    .addFields(
      { name: 'User', value: `${ban.user}`, inline: true },
      { name: 'ID', value: ban.user.id, inline: true },
    )
    .setTimestamp();
  await sendLogEmbed(ban.guild, embed);
});

client.on('messageDelete', async (message) => {
  if (message.partial) {
    try {
      await message.fetch();
    } catch (_) {}
  }
  if (!message.guild || message.author?.bot) return;
  const embed = new EmbedBuilder()
    .setColor(0xe67e22)
    .setTitle('Message Deleted')
    .addFields(
      { name: 'Author', value: message.author ? `${message.author}` : 'Unknown', inline: true },
      { name: 'Channel', value: `${message.channel}`, inline: true },
      { name: 'Content', value: trimText(message.content || 'None'), inline: false },
    )
    .setTimestamp();
  await sendLogEmbed(message.guild, embed);
});

client.on('messageUpdate', async (oldMessage, newMessage) => {
  if (oldMessage.partial) {
    try {
      await oldMessage.fetch();
    } catch (_) {}
  }
  if (newMessage.partial) {
    try {
      await newMessage.fetch();
    } catch (_) {}
  }
  if (!newMessage.guild || newMessage.author?.bot) return;
  if (oldMessage.content === newMessage.content) return;
  const embed = new EmbedBuilder()
    .setColor(0xf1c40f)
    .setTitle('Message Edited')
    .addFields(
      { name: 'Author', value: `${newMessage.author}`, inline: true },
      { name: 'Channel', value: `${newMessage.channel}`, inline: true },
      { name: 'Before', value: trimText(oldMessage.content || 'None'), inline: false },
      { name: 'After', value: trimText(newMessage.content || 'None'), inline: false },
    )
    .setTimestamp();
  await sendLogEmbed(newMessage.guild, embed);
});

client.login(CONFIG.token).catch((error) => {
  console.error('[LOGIN_ERROR]', error);
  process.exit(1);
});
