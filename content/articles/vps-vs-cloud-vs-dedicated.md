---
title: VPS vs cloud vs dedicated servers: how to choose
slug: vps-vs-cloud-vs-dedicated
subtitle: What each type of server really gives you, how they compare on control, isolation, scaling and cost, and how to move between them.
excerpt: VPS, cloud or dedicated? Compare control, performance isolation, scaling and maintenance, and learn when a managed platform is the better fourth option.
category: cloud-hosting
tags: [vps, dedicated-servers, cloud-hosting, server-migration]
seoTitle: VPS vs Cloud vs Dedicated Servers: How to Choose
seoDescription: Compare VPS, cloud and dedicated servers on control, isolation, scaling, cost and upkeep, see when a managed platform fits, and how to migrate between them.
publishedAt: 2026-12-04
updatedAt: 2026-12-04
related: [what-is-cloud-hosting, choose-server-resources, scaling-web-applications]
imageAlt: Three ceramic blocks of increasing size in cream, sand and terracotta
---

When an application outgrows its first home, the next question is usually which kind of server to move to. The three common answers, VPS, cloud and dedicated, overlap more than their names suggest, and providers do not always use the terms consistently.

This guide is for developers and small teams choosing infrastructure for a web app, API or busy website. You will learn what each option actually is, how they compare on the things that matter day to day, what "noisy neighbours" are, and how to move from one to another without downtime.

We also cover a fourth option that is often the right one: a managed app platform, where you do not run a server at all.

## Definitions

### VPS (virtual private server)

A VPS is a virtual machine with a fixed allocation of virtual CPUs (vCPUs), memory and disk, carved out of a physical host by a hypervisor. You get root access and a public IP address. It is typically billed at a flat monthly rate and resized by moving to a bigger plan.

### Cloud server (cloud VM)

A cloud VM is technically similar to a VPS: it is also a virtual machine on shared hardware. The difference is the ecosystem around it. Cloud platforms are built around APIs, metered billing and on-demand resources, and they offer surrounding services such as load balancers, private networks, block storage volumes, object storage, snapshots and managed databases. Creating ten servers is as easy as creating one.

In practice many "VPS" providers now offer most of these features, and the line between the two is blurry. A useful rule: if you think in single long-lived servers, you are using it as a VPS; if you think in disposable, scripted resources, you are using it as cloud.

### Dedicated server

A dedicated server is a whole physical machine rented to you alone. There is no hypervisor sharing the hardware with other customers, so you get every CPU core, all the memory and the full disk throughput. Provisioning can take longer than a VM, and changing hardware usually means ordering a new machine.

![Shared, VPS, cloud and dedicated hosting compared](/images/articles/diagrams/hosting-types.svg "Shared, VPS, cloud and dedicated hosting side by side")

## Comparison table

| Factor | VPS | Cloud VM | Dedicated |
|---|---|---|---|
| Control | Root on a VM | Root on a VM plus APIs for networking and storage | Full hardware, often BIOS/IPMI access |
| Performance isolation | Good; some sharing of CPU and disk | Good; similar to VPS, with dedicated-vCPU options | Complete; no other tenants |
| Scaling | Resize to a larger plan, often with a reboot | Resize, or add servers behind a load balancer via API | Order new hardware; slower |
| Cost model | Flat monthly | Metered (hourly or per second), often with a monthly cap | Monthly or longer terms, sometimes a setup fee |
| Maintenance burden | You manage OS and software | You manage OS and software; more services to configure | You manage OS and software, plus hardware choices and RAID |

All three are unmanaged by default: you are responsible for updates, security, backups and monitoring unless you buy a managed service on top.

## Noisy neighbours and steal time

On any shared host, your VM competes with others for physical CPU, memory bandwidth and disk. When a neighbour is busy, your server can feel slower even though your own load has not changed. This is the "noisy neighbour" problem.

Linux reports it as **steal time**: the share of time your vCPU was ready to run but the hypervisor gave the physical CPU to someone else. You can see it in the `st` column of `vmstat`:

```bash
# Print CPU stats every 5 seconds, 6 times; watch the "st" column
vmstat 5 6
```

Occasional low single-digit steal is normal on shared vCPUs. Consistently high steal during your busy periods means you are not getting the CPU you expected. Fixes, in order of cost:

- Move to a plan with **dedicated vCPUs** (many providers offer these as a separate server line).
- Ask the provider to migrate your VM to a different host.
- Move to a dedicated server if you need predictable performance at all times.

## When to pick each

### Pick a VPS when

- You run one or a few long-lived servers and want a predictable monthly bill.
- Your traffic is steady and a single machine handles it with room to spare.
- You are comfortable maintaining Linux but do not need the wider cloud catalogue.

### Pick cloud VMs when

- You want to script infrastructure (with tools such as Terraform) and rebuild it on demand.
- You need load balancers, private networks, object storage or managed databases alongside your servers.
- Your load varies and you want to add or remove capacity quickly.

### Pick dedicated servers when

- You need sustained high CPU, large amounts of memory or heavy disk throughput, all the time.
- You must guarantee no other tenants share your hardware for compliance or licensing reasons.
- You have the skills to manage hardware-level choices such as RAID and failed-disk replacement.

## The fourth option: a managed app platform

All three server types assume you want to run a server. Many teams do not. If your app runs in a standard runtime (Node.js, Python, PHP, a static site, or anything with a Dockerfile) and fits in a container with CPU and memory limits, a managed app platform handles the operating system, builds, HTTPS and restarts for you.

You give up root access and some low-level tuning. In return you stop patching kernels and configuring web servers. For a small team, that time often matters more than the extra control. [Launchpad](/launchpad) is this kind of platform; for workloads that need more than a single container, our [Cloud Hosting](/cloud-hosting) team can discuss larger arrangements.

## Step by step: migrating between server types

The same process works whether you are moving from a VPS to a dedicated server, from a VM to a managed platform, or the other way round.

1. **Measure the current server.** Record CPU, memory and disk usage at peak times so you can size the new one. Our [resource sizing guide](/resources/choose-server-resources) explains what to look at.
2. **Lower your DNS TTL.** A day or two before the move, set the TTL on the records you will change to something short, such as 300 seconds, so the switch takes effect quickly.
3. **Build the new environment.** Install the same runtime versions, or define the app as a container so the environment is identical.
4. **Copy files and data.** Copy uploaded files and export the database (commands below).
5. **Test on the new server** using its IP address or a temporary hostname, before touching DNS.
6. **Freeze writes and do a final sync.** Put the app into maintenance mode briefly, re-copy changed files and take a fresh database dump.
7. **Switch DNS** to the new server and watch logs and error rates.
8. **Keep the old server for a few days** in case you need to roll back, then cancel it.

Typical copy commands for a PostgreSQL app with an uploads folder:

```bash
# Copy uploaded files to the new server (run on the old server)
rsync -avz --progress /var/www/app/uploads/ deploy@203.0.113.10:/var/www/app/uploads/

# Export the database in PostgreSQL's custom format
pg_dump -Fc -d appdb -f appdb.dump

# Restore it on the new server
pg_restore -d appdb --no-owner --clean --if-exists appdb.dump

# Check the TTL currently being served for your record
dig example.com A +noall +answer
```

## Common mistakes

- **Buying dedicated hardware for peak load that happens twice a year.** Fix: size for normal load and handle peaks with caching or temporary extra capacity.
- **Assuming a VPS includes backups.** Fix: check; many providers sell backups or snapshots as an add-on, and snapshots on the same platform are not off-site backups.
- **Migrating without lowering DNS TTL first.** Fix: lower it at least one full old-TTL period before the switch.
- **Forgetting cron jobs, firewall rules and SSL certificates.** Fix: list everything the old server does before you start.
- **Comparing plans on vCPU count alone.** Fix: check whether vCPUs are shared or dedicated, and compare disk type and included bandwidth.

## Security considerations

- A fresh VM or dedicated server is exposed to the internet immediately. Set up SSH keys, disable password logins and enable a firewall before deploying anything. See our [cloud server security checklist](/resources/secure-a-cloud-server).
- Dedicated servers often include out-of-band management interfaces (IPMI or similar). Keep them off the public internet or behind the provider's VPN.
- When you cancel an old server, make sure the provider wipes the disks, and rotate any credentials that lived on it.
- Transfer database dumps over SSH or another encrypted channel, and delete them from both servers when finished.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Server is slow but your CPU usage looks low | High steal time from noisy neighbours | Check `vmstat`; move to dedicated vCPUs or ask for a host migration |
| Some visitors still reach the old server after the switch | DNS caches holding the old record | Wait out the old TTL; keep the old server running meanwhile |
| `pg_restore` errors about missing roles | Dump references roles that do not exist on the new server | Use `--no-owner`, or create the roles first |
| Disk is much slower on the new server | Different storage type (network volume vs local NVMe) | Check the plan's storage type and test with real workloads before migrating |

## Frequently asked questions

### Is a VPS just a cheaper cloud server?

Often they run on similar technology. The difference is usually the billing model and the surrounding services. Compare what you actually need: if it is one server with a fixed price, a VPS plan is fine.

### Are dedicated servers always faster?

Not always. A dedicated server with older hardware can be slower than a modern cloud VM. What a dedicated server guarantees is consistency: no other tenants compete for its resources.

### Can I move from a dedicated server back to the cloud?

Yes. The same migration steps apply. Containerising the app first makes the move much easier, because the environment travels with the code.

### When is a managed platform better than any server?

When your team's time is the scarcest resource and your app fits the platform's model. If you find yourself spending more time on server upkeep than on the product, it is worth considering.

## Next steps

VPS, cloud and dedicated servers differ mostly in isolation, scaling style and billing. Pick the simplest option that meets your real, measured needs, and keep a migration path open.

- Start with the basics in [what is cloud hosting](/resources/what-is-cloud-hosting)
- Size the new server with [how much CPU, RAM, storage and bandwidth you need](/resources/choose-server-resources)
- Plan for growth with [scaling a web application](/resources/scaling-web-applications)
- Skip server upkeep entirely: see [Launchpad plans and pricing](/launchpad#pricing)
