// Turns the reasons a server gives for kicking the bot, and the errors from
// connecting, into plain words with a hint on what to do.

// Vanilla servers send a translation key; plugins often send plain text.
const KICK_HINTS: Array<[RegExp, string]> = [
  [/not_whitelisted|not white-?listed/i, 'The bot isn\'t on the whitelist. Ask the server owner to run "whitelist add <bot name>".'],
  [/unverified_username|failed to verify username/i, 'The server is in online mode, so the bot needs a Microsoft account. Set MC_AUTH=microsoft in .env (see "Joining another server" in the README).'],
  [/outdated_client|outdated client/i, 'The server runs a newer Minecraft than the bot speaks (26.1). The server needs ViaVersion + ViaBackwards, or run ViaProxy (see the README).'],
  [/outdated_server|outdated server|incompatible/i, 'The server runs a different Minecraft version than MC_VERSION. Try MC_VERSION=auto.'],
  [/banned/i, 'The bot is banned on this server.'],
  [/server_full|server is full/i, 'The server is full.'],
  [/duplicate_login|logged in from another location/i, 'Someone else joined with the same account. Is the bot using your own account while you play?'],
  [/idling|afk/i, 'The server kicked the bot for being idle.']
]

// Pulls the readable text and translation keys out of a kick reason, which
// can be plain text, a chat component, or a chat component as JSON.
export function kickText (reason: unknown): string {
  if (typeof reason === 'string') {
    try {
      return kickText(JSON.parse(reason))
    } catch {
      return reason
    }
  }
  if (reason === null || typeof reason !== 'object') return String(reason ?? '')
  const parts: string[] = []
  const walk = (node: unknown): void => {
    if (typeof node === 'string') {
      parts.push(node)
    } else if (Array.isArray(node)) {
      node.forEach(walk)
    } else if (node !== null && typeof node === 'object') {
      const n = node as Record<string, unknown>
      for (const key of ['translate', 'text', 'value']) if (typeof n[key] === 'string' && n[key] !== '') parts.push(n[key])
      for (const key of ['with', 'extra']) if (n[key] !== undefined) walk(n[key])
    }
  }
  walk(reason)
  return parts.join(' ')
}

export function explainKick (reason: unknown): string {
  const text = kickText(reason)
  const hint = KICK_HINTS.find(([pattern]) => pattern.test(text))?.[1]
  return hint ? `${text}\n${hint}` : text
}

export function explainConnectError (err: Error & { code?: string }, host: string, port: number): string {
  const where = `${host}:${port}`
  const local = host === 'localhost' || host === '127.0.0.1'
  switch (err.code) {
    case 'ECONNREFUSED':
      return local
        ? `Can't reach the server at ${where}. Is it running? Start it with server/start.sh and wait for "Done".`
        : `${where} refused the connection. Is the server running, and is MC_PORT right?`
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
    case 'EAI_FAIL':
      if (host.includes('@')) {
        return `MC_HOST is "${host}", which looks like an email. MC_HOST is the server's address (a name, an IP, or a Tailscale name). The bot account's email goes in BOT_USERNAME, and only with MC_AUTH=microsoft.`
      }
      return `Can't find the host "${host}". Check MC_HOST. For a Tailscale name, check that Tailscale is up: tailscale status`
    case 'ETIMEDOUT':
    case 'EHOSTUNREACH':
    case 'ENETUNREACH':
      return `No answer from ${where}. Check the address, the server's firewall, and (for a 100.x.y.z address) that Tailscale is up: tailscale status`
  }
  if (/not supported|unsupported protocol|no data available for version/i.test(err.message)) {
    return `${err.message}\nMineflayer speaks up to 26.1. A newer server needs ViaVersion + ViaBackwards, or run ViaProxy (see the README).`
  }
  return err.message
}
