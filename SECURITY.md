# Security

## Reporting a problem

Please report it privately with [GitHub's private report form](https://github.com/rauell1/sautibiz/security/advisories/new), not in a public issue. If the form is not available, open an issue that only asks for a private way to reach us. Say what you did, what happened, and what somebody could do with it. Use a practice shop for testing, never somebody else's shop.

## What protects a shop

- Passwords and recovery codes are stored only as scrypt hashes. Eight wrong tries pause sign in for a while.
- Sign-in tokens are random, stored only as hashes, and kept in a cookie that scripts cannot read.
- Every query is limited to the signed-in shop.
- Changing the password, making a recovery code and deleting the shop all ask for the password again.
- A recovery code works once. Changing or resetting the password signs out every device.
- Messages from customers are treated as untrusted text. WhatsApp deliveries must carry a valid signature.
- The site loads nothing from other websites, cannot be shown inside another page, and is served only over https.

Only the version on the `main` branch is supported.
