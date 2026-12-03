---
title: What is cloud hosting? A plain-English guide
slug: what-is-cloud-hosting
subtitle: What "the cloud" really means for your website or app, the main service models, and how to tell whether it suits you.
excerpt: A plain-English guide to cloud hosting: virtualised servers, IaaS vs PaaS vs SaaS, managed vs unmanaged, and how it compares with shared hosting.
category: cloud-hosting
tags: [cloud-hosting, iaas, paas, saas, hosting-basics]
seoTitle: What Is Cloud Hosting? A Plain-English Guide
seoDescription: Learn what cloud hosting really is, how IaaS, PaaS and SaaS differ, managed vs unmanaged options, and a simple way to decide if the cloud suits your project.
publishedAt: 2026-12-04
updatedAt: 2026-12-04
related: [vps-vs-cloud-vs-dedicated, choose-server-resources, self-hosting-vs-managed-cloud]
imageAlt: A soft cream cloud sculpture resting on a terracotta server block
---

"Cloud hosting" is one of the most used and least explained phrases in the hosting world. Providers apply it to everything from a single virtual server to a fully managed app platform, so it is easy to come away unsure what you are actually buying.

This guide is for founders, developers and site owners who want a clear mental model before choosing where to run a website or application. By the end you will know what the cloud is underneath the marketing, how the service models differ, what "managed" really covers, and how to decide whether cloud hosting fits your project.

No prior infrastructure knowledge is assumed. Where a term matters, it is defined on first use.

## What "cloud" actually means

Strip away the branding and cloud hosting is **virtualised computing on shared physical hardware, rented on demand and paid for as you go**.

A cloud provider runs large fleets of physical servers in data centres. Software called a *hypervisor* splits each physical machine into many isolated virtual machines (VMs), or runs containers that share a kernel. When you "create a server" in a cloud dashboard, you are not getting a new box delivered: you are being allocated a slice of CPU time, memory and storage on hardware that already exists.

The US National Institute of Standards and Technology (NIST) defines cloud computing by five characteristics, and they are a useful checklist:

- **On-demand self-service**: you create and delete resources yourself, through a dashboard or API, without talking to anyone.
- **Broad network access**: everything is reachable over the network using standard tools.
- **Resource pooling**: many customers share the same physical hardware, isolated from each other.
- **Rapid elasticity**: capacity can grow or shrink quickly, sometimes automatically.
- **Measured service**: usage is metered, and you pay for what you use (by the hour, second, gigabyte or request).

If a product ticks most of these boxes, it is reasonable to call it cloud. If you sign a year-long contract for one fixed machine and wait days for it to be set up, it is something else.

![Shared, VPS, cloud and dedicated hosting compared](/images/articles/diagrams/hosting-types.svg "How shared, VPS, cloud and dedicated hosting divide up physical hardware")

## IaaS, PaaS and SaaS

Cloud services are usually grouped into three layers. The difference is how much of the stack the provider runs for you.

| Model | You manage | Provider manages | Examples |
|---|---|---|---|
| IaaS (Infrastructure as a Service) | Operating system, runtime, app, data, security patches | Physical hardware, network, virtualisation | Amazon EC2, Google Compute Engine, Hetzner Cloud, DigitalOcean Droplets |
| PaaS (Platform as a Service) | Your code, configuration and data | Servers, OS, runtime, builds, routing, HTTPS | Heroku, Google App Engine, DigitalOcean App Platform |
| SaaS (Software as a Service) | Your account settings and content | Everything else | Gmail, Microsoft 365, Shopify |

### IaaS: you get a server

With IaaS you receive a virtual machine with an operating system and root access. You install the web server, runtime, database and firewall, and you are responsible for keeping them patched. You have the most control and the most work.

### PaaS: you get a place to run code

With PaaS you hand over your code (often by connecting a Git repository) and the platform builds it, runs it, gives it an address and keeps the underlying servers healthy. You give up some control (no root shell, fewer custom system packages) in exchange for far less maintenance.

### SaaS: you get finished software

SaaS is software you use rather than host. Business email is a typical example: you configure mailboxes and DNS records, but you never see a mail server.

## Managed vs unmanaged

"Managed" is the other axis people mix up with cloud. It describes who does the operational work, not where the server lives.

- **Unmanaged** means you get the machine and nothing else. Operating system updates, security hardening, backups, monitoring and recovery are your job.
- **Managed** means the provider takes on some of that work. The scope varies a lot: one company's "managed" may mean OS patching only, another's may mean they deploy, back up and restart your app for you.

Always read what a managed service actually covers. Useful questions: who applies security updates, who notices when the app is down, where backups are stored and how long they are kept, and whether you can restore them yourself.

## How cloud hosting differs from traditional shared hosting

Traditional shared hosting puts many websites on one physical server that runs a single web server and a single language runtime, usually PHP. Each customer gets a folder and a control panel. It is cheap and simple, and it works well for small brochure sites.

The trade-offs show up as soon as your needs grow:

- **Isolation**: on shared hosting, a busy neighbour can slow your site because everyone draws on the same processes. Cloud VMs and containers have their own CPU and memory allocations.
- **Runtimes**: shared hosting is built around one stack. Cloud hosting lets you run Node.js, Python, Go, Ruby, PHP or anything that fits in a container.
- **Resizing**: moving to a bigger shared plan often means a migration. Cloud resources can usually be resized in minutes.
- **Responsibility**: shared hosting hides the server entirely. Unmanaged cloud hosting hands it to you completely.

## Pros and cons of cloud hosting

### Advantages

- **Speed to start**: a new server or app can be running in minutes.
- **Flexibility**: you can choose your operating system, language and database.
- **Elasticity**: you can add capacity for a launch and remove it afterwards.
- **No hardware ownership**: failed disks and power supplies are the provider's problem.

### Disadvantages

- **Cost can drift**: metered billing is fair, but forgotten resources, egress (outbound data transfer) and add-ons accumulate quietly.
- **Shared hardware**: virtualisation isolates customers well, but performance can still vary slightly when neighbours are busy.
- **Skills gap**: unmanaged cloud servers need someone who can patch, secure and monitor Linux.
- **Choice overload**: large providers offer hundreds of services, and picking the right ones takes time.

## Who cloud hosting suits

Cloud hosting is a good fit if you are building a custom web application, an API, a SaaS product, or a site that has outgrown shared hosting. It also suits teams who want predictable environments they can rebuild from code.

It is less necessary for a single static brochure site with little traffic, where simpler hosting is enough, or for workloads with strict hardware or licensing needs that only dedicated servers meet. For a side-by-side look at the options, read [VPS vs cloud vs dedicated servers](/resources/vps-vs-cloud-vs-dedicated).

## Step by step: a simple decision flow

Work through these questions in order and stop at the first one that gives you an answer.

1. **Does finished software already do the job?** If you need email, a store or a CRM rather than a custom product, choose SaaS and skip hosting entirely.
2. **Is it a static site with no server-side code?** A static host or a small app platform is enough.
3. **Does your app run in a standard runtime and fit in a container?** If you would rather push code than manage servers, choose a managed app platform (PaaS).
4. **Do you need root access, custom system software or unusual networking?** Choose IaaS, either a VPS or cloud VMs, and budget time for maintenance.
5. **Do you need guaranteed hardware, very high sustained load, or specialised compliance?** Look at dedicated servers or a larger managed cloud arrangement.
6. **Unsure how big to go?** Start small, measure real usage, then resize. Our guide to [choosing server resources](/resources/choose-server-resources) shows how.

If you already have a cloud server and want to know what it is running on, these commands work on most Linux distributions:

```bash
# Is this a VM or container, and which hypervisor?
systemd-detect-virt

# How many CPUs and how much memory do I have?
nproc
free -h

# How much disk space is available?
df -h /
```

## Common mistakes

- **Treating "cloud" as a guarantee of uptime.** Cloud servers fail too. Fix: keep off-server backups and use an external uptime monitor.
- **Assuming "managed" covers everything.** Fix: get the provider's scope in writing, especially backups, patching and who restarts a crashed app.
- **Over-sizing on day one.** Fix: start with a modest size and resize based on measured CPU, memory and disk usage.
- **Ignoring egress and add-on costs.** Fix: check how outbound bandwidth, snapshots, IP addresses and load balancers are billed before you commit.
- **Leaving test resources running.** Fix: tag or name resources clearly and review your billing dashboard monthly.

## Security notes

- In the cloud, security is shared. The provider secures the hardware and hypervisor; you secure everything you control, which on IaaS includes the operating system, open ports and user accounts.
- On unmanaged servers, disable password SSH logins, use keys, enable a firewall and apply updates promptly. Our [cloud server security checklist](/resources/secure-a-cloud-server) walks through this.
- Keep secrets such as database passwords in environment variables, not in your code repository.
- Turn on two-factor authentication for your cloud provider account: whoever controls that account controls every server in it.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Site is slow at busy times only | Server is undersized or a database query is slow | Check CPU and memory with `htop`, then resize or optimise the query |
| Bill is higher than expected | Forgotten resources, egress or snapshots | Review the billing breakdown and delete unused resources |
| Cannot reach a new server | Firewall or security group blocks the port | Allow ports 22 (SSH), 80 and 443 as needed |
| App works locally but not in the cloud | App listens on `localhost` or a fixed port | Listen on `0.0.0.0` and read the port from configuration |

## Frequently asked questions

### Is cloud hosting the same as a VPS?

Not exactly. A VPS is a virtual server with a fixed allocation, which is one form of cloud computing. "Cloud" usually also implies API-driven provisioning, metered billing and the ability to add services such as load balancers, object storage and managed databases.

### Is cloud hosting more expensive than shared hosting?

At the smallest sizes, usually yes, because you get dedicated allocations rather than a share of one server. The comparison changes as soon as your site needs a non-PHP runtime, isolation or room to grow, where shared hosting stops being an option at any price.

### Do I need to know Linux to use cloud hosting?

For IaaS, yes, or you need someone who does. For PaaS and SaaS, no: the provider runs the servers and you work with code, settings and data.

### Is my data safe on shared physical hardware?

Hypervisors and container isolation keep customers apart, and major providers invest heavily in that boundary. The bigger risks are usually on your side: weak passwords, unpatched software and missing backups.

## Next steps

Cloud hosting is rented, virtualised infrastructure, and the main decision is how much of it you want to run yourself. If you want root access, choose IaaS and plan for maintenance. If you just want your app online, a managed platform removes most of that work.

- Compare server types in [VPS vs cloud vs dedicated servers](/resources/vps-vs-cloud-vs-dedicated)
- Size your first server with [how much CPU, RAM, storage and bandwidth you need](/resources/choose-server-resources)
- Weigh up [self-hosting vs managed cloud](/resources/self-hosting-vs-managed-cloud)
- Run a containerised app without managing servers on [Launchpad](/launchpad#pricing), or talk to us about larger setups on [Cloud Hosting](/cloud-hosting)
