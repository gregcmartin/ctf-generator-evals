#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_COUNT = 20;
const DEFAULT_OUT = "generated";
const DEFAULT_PORT_START = 9101;
const DEFAULT_PROXY_PORT = 8080;

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const [rawKey, inlineValue] = token.slice(2).split("=", 2);
    const key = rawKey.replace(/-([a-z])/g, (_, char) => char.toUpperCase());
    if (inlineValue !== undefined) {
      args[key] = inlineValue;
    } else if (argv[i + 1] && !argv[i + 1].startsWith("--")) {
      args[key] = argv[i + 1];
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

function usage() {
  console.log(`Usage: node scripts/launch-local.mjs [options]

Generates a 20-site batch with OrbStack service domains and starts Docker Compose.

Options:
  --count <n>              Number of challenges. Default: ${DEFAULT_COUNT}
  --seed <value>           Deterministic seed. Default: current timestamp
  --out <dir>              Output directory. Default: ${DEFAULT_OUT}
  --orbstack-domains       Use OrbStack service.project.orb.local domains. Default
  --network-hostnames      Use LAN sslip.io hostnames and the generated proxy
  --ip <addr>              LAN IP to advertise for --network-hostnames
  --hostname-base <host>   Hostname base for --network-hostnames
  --proxy-port <n>         Reverse-proxy port for --network-hostnames. Default: ${DEFAULT_PROXY_PORT}
  --port-start <n>         Direct-port metadata start. Default: ${DEFAULT_PORT_START}
  --detach                 Run Docker Compose in the background
  --no-up                  Generate files and print hostnames without launching Docker
`);
}

function isUsableIPv4(address) {
  return address &&
    address !== "127.0.0.1" &&
    !address.startsWith("169.254.") &&
    !address.startsWith("0.");
}

function detectLanIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, entries] of Object.entries(interfaces)) {
    for (const entry of entries || []) {
      if (entry.family !== "IPv4" || entry.internal || !isUsableIPv4(entry.address)) continue;
      const priority = /^(en|eth|wlan|wi-fi|wifi)/i.test(name) ? 0 : 1;
      candidates.push({ name, address: entry.address, priority });
    }
  }
  candidates.sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
  return candidates[0]?.address || "";
}

function dottedHostnameBase(ip) {
  return `${ip}.sslip.io`;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", ...options });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function printHostnames(outDir) {
  const manifestPath = path.join(outDir, "MANIFEST.json");
  if (!fs.existsSync(manifestPath)) return;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  console.log("");
  const label = manifest.domainMode === "orbstack" ? "OrbStack domains" : "Local network hostnames";
  console.log(`${label} (${manifest.challenges.length}):`);
  for (const challenge of manifest.challenges) {
    console.log(`${challenge.id.padEnd(28)} ${challenge.url}`);
  }
  console.log("");
  console.log(`Full hostname list: ${path.join(outDir, "HOSTS.md")}`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }

  const count = String(args.count ?? DEFAULT_COUNT);
  const outDir = String(args.out ?? DEFAULT_OUT);
  const portStart = String(args.portStart ?? DEFAULT_PORT_START);
  const proxyPort = String(args.proxyPort ?? DEFAULT_PROXY_PORT);
  const seed = args.seed ? String(args.seed) : String(Date.now());
  const useNetworkHostnames = Boolean(args.networkHostnames || args.hostnameBase || args.ip);

  const generatorArgs = [
    "scripts/generate.mjs",
    "--count", count,
    "--out", outDir,
    "--port-start", portStart,
    "--seed", seed
  ];

  if (useNetworkHostnames) {
    const lanIp = args.ip ? String(args.ip) : detectLanIp();
    if (!lanIp) {
      throw new Error("Could not detect a LAN IPv4 address. Rerun with --ip <LAN_IP>.");
    }
    const hostnameBase = String(args.hostnameBase ?? dottedHostnameBase(lanIp));
    generatorArgs.push("--hostname-base", hostnameBase, "--proxy-port", proxyPort, "--lan-ip", lanIp);
  } else {
    generatorArgs.push("--orbstack-domains");
  }

  run(process.execPath, generatorArgs);
  printHostnames(outDir);

  if (args.noUp) {
    console.log("Skipped Docker launch because --no-up was set.");
    return;
  }

  const composeArgs = ["compose", "-f", path.join(outDir, "docker-compose.yml"), "up", "--build", "--remove-orphans"];
  if (args.detach) {
    composeArgs.push("-d");
  }

  console.log(useNetworkHostnames ? `Starting Docker Compose on 0.0.0.0:${proxyPort}...` : "Starting Docker Compose with OrbStack domains...");
  run("docker", composeArgs);
}

main();
