---
title: Quantum computing could break today's encryption. Is your business ready?
slug: quantum-computing-q-day-encryption
subtitle: Nobody can say when Q-Day will come. But the data it would expose is being collected today, and regulators want the old algorithms gone by 2035. Here's what that means for you, and what to do this quarter.
excerpt: What Q-Day means for a small or mid-sized business: what quantum computers break and what they don't, the 2030 and 2035 deadlines, and a practical checklist for this quarter.
category: security
tags: [quantum-computing, post-quantum-cryptography, encryption, tls, compliance]
author: Usman Ahzaz
seoTitle: Quantum Computing Could Break Today's Encryption. Is Your Business Ready?
seoDescription: What quantum computers will break, what stays safe, the NIST 2030/2035 deadlines and a 7-step post-quantum checklist for small and mid-sized businesses.
publishedAt: 2026-12-11
updatedAt: 2026-12-11
reviewedAt: 2026-12-11
related: [secure-a-cloud-server, protect-website-from-malware-and-vulnerabilities, backups-and-disaster-recovery]
imageAlt: A terracotta clay quantum computer, its tiered plates wrapped in coiled wires, hanging above a small clay padlock
---

When clients ask me about quantum computing, the question is usually some version of "should I be worried?" My honest answer: don't panic, but you should already have started. Not because a quantum computer is about to crack your website next month (it isn't), but because replacing cryptography takes years, and some of what you encrypt today has to stay secret for longer than that.

This is the explanation I'd give over coffee: what Q-Day actually means, what it does and doesn't break, what the official deadlines are, and what a small or mid-sized business can realistically do this quarter.

## What "Q-Day" means

Most of the security you rely on every day (the padlock in your browser, your SSH keys, the signatures on software updates, your single sign-on) is built on a handful of public-key algorithms, mainly RSA and elliptic-curve cryptography. They are safe because certain maths problems, like factoring very large numbers, would take a normal computer longer than the age of the universe to solve.

A large, reliable quantum computer running Shor's algorithm changes that. It could solve those problems in hours or days. "Q-Day" is shorthand for the day such a machine exists and can be pointed at real keys.

Nobody can give you a date, and you should be suspicious of anyone who does. What we can track is the estimated size of the machine required, and that number keeps falling. In 2019, Craig Gidney and Martin Ekerå estimated that breaking a 2048-bit RSA key would take about 20 million noisy qubits running for eight hours. In May 2025, Gidney published a revised estimate of **under one million** noisy qubits, in under a week. Today's largest machines have at most a few thousand physical qubits, and they are still far too error-prone for this. So the gap is large. It's just closing from both ends at once: the hardware gets better while the algorithms get cheaper.

## What it breaks, and what it doesn't

"Quantum breaks encryption" is a headline, not a description. The damage is specific, and knowing where it lands tells you where to spend your time.

| What it is | Where you meet it | After Q-Day |
|---|---|---|
| RSA, Diffie-Hellman | Older TLS, VPNs, PGP/GPG, code signing | **Broken.** Must be replaced. |
| Elliptic curves (ECDH, ECDSA, X25519, Ed25519) | Modern TLS, SSH keys, passkeys, crypto wallets | **Broken.** Must be replaced. |
| AES (symmetric encryption) | Disk and database encryption, the bulk of TLS traffic | **Fine.** Grover's algorithm weakens it somewhat; AES-256 has plenty of margin. |
| SHA-256, SHA-3 (hashing) | Passwords, integrity checks, signatures | **Fine** at current sizes. |

There's one more distinction that most articles skip, and it matters for prioritising: **key exchange and signatures fail differently.** If an attacker records an encrypted conversation today, they can decrypt it later once they can break the key exchange. That makes key exchange urgent now. A signature, on the other hand, can only be forged once the attacker has the quantum computer. A recording of your signed software update from 2026 doesn't help anyone forge one in 2026.

So signatures are less urgent, with one big exception: anything long-lived that is hard to replace, like root certificates, firmware in devices you can't easily update, or signed documents that need to stay trustworthy for decades.

## "Harvest now, decrypt later" is the part that's already real

Intelligence agencies and well-funded criminal groups store large amounts of encrypted traffic they can't read yet. Storage is cheap. If even a fraction of it becomes readable in ten years, it was worth keeping.

For a business, the question isn't only "when is Q-Day?" It is: how long does my data need to stay private, and how long will it take me to switch? Michele Mosca, a researcher at the University of Waterloo, put this into a simple rule that I find more useful than any prediction.

> [!IMPORTANT]
> **Mosca's rule: if X + Y is greater than Z, you have a problem.** X is how many years your data must stay secret. Y is how many years it will take you to migrate. Z is how many years until a quantum computer can break your encryption.
>
> A clinic keeping patient records for 10 years, with a 5-year migration ahead of it, is exposed if Q-Day lands any time in the next 15 years. That isn't a comfortable bet.

Y is the number people underestimate. NIST's own transition report notes that previous cryptographic changes, such as moving the industry off SHA-1, have taken 10 to 20 years. Your share of that is smaller, but it still involves vendors, contracts and old systems nobody wants to touch.

## The replacements exist, and the deadlines are set

This is the good news. We aren't waiting on science any more. In August 2024, NIST published the first three post-quantum cryptography (PQC) standards:

- **FIPS 203 (ML-KEM)** for key exchange. This is the one that addresses "harvest now, decrypt later".
- **FIPS 204 (ML-DSA)** for digital signatures, the general-purpose choice.
- **FIPS 205 (SLH-DSA)**, a hash-based signature scheme: slower and larger, but built on very conservative assumptions.

In March 2025, NIST also selected HQC as a backup key-exchange algorithm, based on different maths, in case a weakness is ever found in ML-KEM.

The timelines are now firm enough to plan around:

- **NIST (US):** its final transition report, NIST IR 8547 (October 2026), deprecates quantum-vulnerable public-key algorithms after 2030 and disallows them under NIST standards after 2035.
- **US federal government:** Executive Order 14412 (June 2026) and OMB memo M-26-15 require the most sensitive federal systems to use post-quantum key exchange by 31 December 2030 and post-quantum signatures by 31 December 2031.
- **UK NCSC:** organisations should finish discovery and set migration goals by 2028, complete their highest-priority migrations by 2031, and finish everything by 2035.

If you sell to government, finance or healthcare, expect these dates to show up in security questionnaires and contracts well before they show up in law.

## A lot of it has already happened, quietly

Here is the part that surprises people: if you browsed the web today in Chrome, Edge or Firefox, much of your traffic probably already used post-quantum key exchange. Browsers began switching on a hybrid of classical X25519 and ML-KEM by default in 2024, and large CDNs such as Cloudflare negotiate it automatically.

OpenSSH has used a post-quantum key exchange by default since version 9.0, switched to ML-KEM in 10.0 (April 2025), and from 10.1 warns you when a connection isn't post-quantum. OpenSSL 3.5 (April 2025) added all three NIST algorithms. Signal and Apple's iMessage moved their messaging protocols over in 2023 and 2024.

> The connection between your visitor and your CDN may already be quantum-safe. The connection between your CDN and your server usually isn't.

That's where the real work is for most businesses: the back half. Origin servers on old operating systems. Internal APIs. The VPN appliance from 2019. A Java service pinned to an old library. Backups encrypted to an RSA key. The payment provider you've never asked.

## What to do this quarter

None of this needs a big programme or a consultant on day one. Here is what I'd do in the next three months at a company of 10 to 200 people.

1. **Make a list of where you use public-key cryptography.** Websites and APIs (TLS), load balancers, SSH, VPNs, single sign-on (SAML/OIDC), code signing, database connections, email (S/MIME, PGP), encrypted backups, IoT devices, and every SaaS tool that holds sensitive data. A spreadsheet is fine. Most companies discover they didn't have one.
2. **Sort your data by how long it must stay secret.** Marketing analytics: months. Customer contracts: years. Medical, legal, financial and HR records, trade secrets, source code: often a decade or more. The long-lived categories go to the top of the list.
3. **Take the free upgrades.** Move servers to OpenSSL 3.5 or newer and OpenSSH 10 or newer, use TLS 1.3 everywhere, and turn on the hybrid `X25519MLKEM768` key exchange where your web server supports it.
4. **Use AES-256 for data at rest that must last.** It's usually a configuration change, and it removes any doubt about symmetric encryption.
5. **Ask your vendors specific questions.** Which post-quantum algorithms do you support today? Is it hybrid? Which parts of your product are still RSA or ECC only? What is your date for ML-KEM and ML-DSA? Are your implementations FIPS-validated? Vague answers are a signal in themselves.
6. **Build for change, not for one algorithm.** Keep algorithms in configuration rather than hard-coded, prefer short-lived certificates that renew automatically, and know who owns each key. Security people call this "crypto-agility": the companies that cope best with this migration will be the ones that can swap the next algorithm too.
7. **Don't neglect the basics.** Multi-factor authentication, prompt patching, least-privilege access and tested backups. A phished password beats a quantum computer every time, and it's available today.

To check whether a server already offers post-quantum key exchange, run this from a machine with OpenSSL 3.5 or newer. If it connects, it does:

```bash
openssl s_client -connect yoursite.com:443 -groups X25519MLKEM768
```

## Be careful with "quantum-safe" on a sales page

Expect a lot of products to be labelled "quantum-safe", "quantum-proof" or "quantum-resistant" over the next few years. Some will be excellent. Some will be marketing. A few simple tests help:

- **Can they name the algorithm?** "ML-KEM-768 in hybrid with X25519" is an answer. "Military-grade quantum encryption" isn't.
- **Is it a NIST-standardised algorithm, or something proprietary?** Home-made cryptography is a red flag, quantum or not.
- **Is it actually QKD?** "Quantum key distribution" is a different, hardware-based technology. National security agencies in the US and UK don't recommend it for most organisations. If you're being sold QKD for an ordinary business network, get a second opinion.

## What we're doing at RemoteGeeks

Hosting providers sit in the middle of this problem. Our customers' sites, apps, domains and email run on infrastructure we manage, so many of the upgrades above are ours to make, not theirs.

We're building a security add-on for RemoteGeeks customers to make this easier: to show where a project still depends on quantum-vulnerable cryptography and to help move it to the current standards. It isn't released yet, and I'd rather under-promise here. When it ships, we'll publish exactly which protections it covers, which standards it follows and what it doesn't do. No product, ours included, should be treated as a blanket guarantee of quantum resistance.

In the meantime, if you host with us and want to know where your project stands, [ask our support team](/contact). We'll tell you plainly what's already post-quantum and what isn't.

## Frequently asked questions

### When will Q-Day happen?

Nobody knows, and nobody can know yet. Estimates of the machine needed keep shrinking, and regulators have chosen 2030 to 2035 as the window for moving off RSA and elliptic curves. Plan around those deadlines rather than a guess about the hardware.

### Is my website's HTTPS already broken?

No. Nothing in use today can break it. The risk is that traffic recorded now could be decrypted later, which is why switching key exchange to ML-KEM matters first.

### Is AES-256 quantum-safe?

Yes, as far as anyone knows. Quantum computers weaken symmetric encryption much less than public-key cryptography, and AES-256 keeps a large safety margin.

### Do small businesses really need to do anything?

Yes, but mostly through normal upgrades: current OpenSSL and OpenSSH, TLS 1.3, and asking vendors the right questions. Start with the data that has to stay private for many years.

## The bottom line

Q-Day isn't a date you can put in a calendar. It's a risk with a known shape: the algorithms that will fail are known, the replacements are standardised, and the regulators have set 2030 and 2035 as the line. The businesses that start now get to do this calmly, system by system, as part of normal upgrades. The ones that wait will do it in a hurry, under contract pressure, at a much higher price.

Make the list. Sort the data. Take the free upgrades. Then keep going.

## Sources and further reading

- NIST, [Transition to Post-Quantum Cryptography Standards (NIST IR 8547, October 2026)](https://csrc.nist.gov/pubs/ir/8547/final)
- NIST, [first three finalised post-quantum encryption standards (August 2024)](https://www.nist.gov/news-events/news/2024/08/nist-releases-first-3-finalized-post-quantum-encryption-standards)
- NIST, [HQC selected as a fifth algorithm for post-quantum encryption (March 2025)](https://www.nist.gov/news-events/news/2025/03/nist-selects-hqc-fifth-algorithm-post-quantum-encryption)
- UK National Cyber Security Centre, [Timelines for migration to post-quantum cryptography](https://www.ncsc.gov.uk/guidance/pqc-migration-timelines)
- C. Gidney, [How to factor 2048 bit RSA integers with less than a million noisy qubits (May 2025)](https://arxiv.org/abs/2505.15917)
- OpenSSH, [Post-quantum cryptography](https://www.openssh.com/pq.html)
- NIST NCCoE, [Migration to Post-Quantum Cryptography](https://pages.nist.gov/nccoe-migration-post-quantum-cryptography/)
- [How to secure a cloud server](/resources/secure-a-cloud-server) and [Backups and disaster recovery](/resources/backups-and-disaster-recovery) on RemoteGeeks Resources
