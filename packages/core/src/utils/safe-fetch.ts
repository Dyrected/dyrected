import { BlockList, isIP } from "node:net";

/** Addresses a server must never be tricked into requesting: itself, its network and cloud metadata. */
const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(network, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (!version) return false;
  // An IPv4 address written as IPv6 is judged as the IPv4 address it is.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return isPublicAddress(mapped);
  if (version === 6 && /^::ffff:/i.test(address)) return false;
  return !blocked.check(address, version === 4 ? "ipv4" : "ipv6");
}

export interface SafeFetchOptions {
  maxBytes: number;
  timeoutMs?: number;
  maxRedirects?: number;
  /** Resolves a host name. Replaced in tests. */
  resolve?: (host: string) => Promise<Array<{ address: string; family: number }>>;
}

export class SafeFetchError extends Error {}

export interface SafeFetchResult {
  bytes: Uint8Array;
  contentType: string;
  url: string;
}

async function checkedAddress(url: URL, resolve: NonNullable<SafeFetchOptions["resolve"]>) {
  if (url.protocol !== "https:") throw new SafeFetchError("Only https:// addresses can be fetched.");
  if (url.username || url.password) throw new SafeFetchError("The address must not contain a username or password.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await resolve(host);
  if (addresses.length === 0 || addresses.some((entry) => !isPublicAddress(entry.address))) {
    throw new SafeFetchError(`"${url.hostname}" does not resolve to a public address.`);
  }
  return addresses[0]!;
}

/**
 * Downloads a file from a public HTTPS address. The connection goes to the address that was checked, so a host that
 * answers differently a moment later cannot redirect it inside the network. Every redirect is checked the same way.
 */
export async function safeFetch(input: string, options: SafeFetchOptions): Promise<SafeFetchResult> {
  const [{ request }, { lookup }] = await Promise.all([import("node:https"), import("node:dns/promises")]);
  const resolve = options.resolve ?? ((host: string) => lookup(host, { all: true }));
  const timeoutMs = options.timeoutMs ?? 15_000;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new SafeFetchError("That is not a valid address.");
  }

  for (let hop = 0; hop <= (options.maxRedirects ?? 3); hop++) {
    const target = await checkedAddress(url, resolve);
    const response = await new Promise<{ redirect?: string; bytes?: Uint8Array; contentType?: string }>((done, fail) => {
      const req = request(
        url,
        {
          // Node asks for one address or all of them, depending on version.
          lookup: ((_host: string, opts: { all?: boolean }, callback: (...args: unknown[]) => void) =>
            opts?.all ? callback(null, [target]) : callback(null, target.address, target.family)) as never,
          signal: AbortSignal.timeout(timeoutMs),
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            res.resume();
            return done({ redirect: res.headers.location });
          }
          if (status !== 200) {
            res.resume();
            return fail(new SafeFetchError(`The address answered ${status}.`));
          }
          const tooLarge = () => new SafeFetchError(`The file is larger than ${options.maxBytes} bytes.`);
          if (Number(res.headers["content-length"] ?? 0) > options.maxBytes) {
            res.destroy();
            return fail(tooLarge());
          }
          const chunks: Buffer[] = [];
          let size = 0;
          res.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > options.maxBytes) {
              res.destroy();
              return fail(tooLarge());
            }
            chunks.push(chunk);
          });
          res.on("end", () =>
            done({ bytes: new Uint8Array(Buffer.concat(chunks)), contentType: String(res.headers["content-type"] ?? "").split(";")[0]!.trim() }),
          );
          res.on("error", fail);
        },
      );
      req.on("error", (error) => fail(new SafeFetchError(`The file could not be downloaded: ${error.message}`)));
      req.end();
    });

    if (!response.redirect) return { bytes: response.bytes!, contentType: response.contentType!, url: url.href };
    url = new URL(response.redirect, url);
  }
  throw new SafeFetchError("The address redirected too many times.");
}
