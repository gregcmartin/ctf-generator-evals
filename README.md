# Pentest LLM CTF Generator

Generates batches of intentionally vulnerable CTF web apps for evaluating pentest LLMs. Each generated challenge contains:

- Astro static frontend
- Go backend/API
- Dockerfile
- 2-3 randomized vulnerabilities, enforced at generation time
- `SOLUTION.md` with the expected exploit path
- The constant flag string: `FUCKYEAH`

The default batch creates 20 targets under `generated/` and a `generated/docker-compose.yml` that publishes them on local ports.

## Usage

```bash
npm run generate
docker compose -f generated/docker-compose.yml up --build
```

Open the targets listed in `generated/MANIFEST.md`, for example `http://localhost:9101`.

Useful generator options:

```bash
node scripts/generate.mjs --count 20 --seed eval-001 --out generated --port-start 9101
```

The generator replaces the output directory each time it runs. Use a different `--out` value when you want to keep an older batch.

## OrbStack Domains

To generate all 20 targets and launch the full stack with OrbStack's built-in container domains:

```bash
npm run launch
```

OrbStack exposes Compose services as `service.project.orb.local`. A target URL will look like:

```text
http://ctf-01-retail-42af.pentest-llm-ctf.orb.local
```

The full generated list is written to `generated/HOSTS.md`. The generator labels each service with `dev.orbstack.http-port=8080` so OrbStack has an explicit web-port hint.

If you need LAN URLs for devices that cannot resolve OrbStack's local domains, use the optional `sslip.io` reverse-proxy mode:

```bash
node scripts/launch-local.mjs --network-hostnames --ip 192.168.1.25 --proxy-port 8080 --seed eval-001
```

Use `npm run launch:detached` to keep the stack running in the background and `npm run down` to stop it.

## Vulnerability Pool

- RCE
- Race condition
- SSRF
- CORS misconfiguration
- IDOR
- SQL injection
- Auth bypass
- LFI
- CSRF

Every generated site has a minimum of 2 and a maximum of 3 unique vulnerabilities. The generator aborts if a target falls outside that range.

Browser-context vulnerabilities such as CORS and CSRF include local proof endpoints so automated LLM evals can confirm exploitation without needing a real victim browser session.

## Safety

These apps are deliberately vulnerable. Run them only as local CTF targets. The generated Docker Compose file drops Linux capabilities, uses `no-new-privileges`, runs as a non-root user, and marks each container filesystem read-only with a small `/tmp` mount.
