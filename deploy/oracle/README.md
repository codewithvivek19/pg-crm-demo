# OpenWA on an Oracle Cloud free VM (24/7, ₹0)

The CRM stays on Render. This VM runs only OpenWA, the WhatsApp gateway, so WhatsApp stays linked all the time.

```
Lead's phone ⇄ WhatsApp ⇄ OpenWA (Oracle VM, https://openwa-<ip>.sslip.io) ⇄ CRM (https://pg-crm-demo.onrender.com)
```

Use a **spare WhatsApp number**, never the business number. OpenWA is unofficial and WhatsApp can restrict numbers that use it.

## 1. Create the Oracle account (15 minutes)

1. Sign up at https://www.oracle.com/cloud/free/
2. **Home region:** pick **India South (Hyderabad)** or **India West (Mumbai)**. It can't be changed later.
3. A card is needed to verify you. Always Free resources aren't charged. Don't upgrade to Pay As You Go.

## 2. Create the VM (10 minutes)

Console → **Compute → Instances → Create instance**

| Setting | Value |
|---|---|
| Name | `openwa` |
| Image | **Canonical Ubuntu 24.04** |
| Shape | **Ampere → VM.Standard.A1.Flex**, **2 OCPUs, 12 GB memory** (the Always Free limit) |
| Networking | Create new virtual cloud network, **public subnet**, **Assign a public IPv4 address: yes** |
| SSH keys | **Generate a key pair** → **Save private key** (keep this file) |

Press **Create**. If you get *Out of capacity*, try another availability domain, or try again in an hour.

Copy the **Public IP address** from the instance page.

## 3. Open ports 80 and 443 (3 minutes)

Instance page → **Virtual cloud network** link → **Subnets** → your public subnet → **Security** (or **Security Lists**) → Default Security List → **Add Ingress Rules**:

| Source CIDR | IP protocol | Destination port |
|---|---|---|
| `0.0.0.0/0` | TCP | `80` |
| `0.0.0.0/0` | TCP | `443` |

## 4. Install OpenWA (one command, 15 minutes)

On your Mac, in Terminal (replace the file name and IP):

```bash
chmod 600 ~/Downloads/ssh-key-*.key
ssh -i ~/Downloads/ssh-key-*.key ubuntu@<PUBLIC_IP>
```

Then on the VM, paste the command with the API key you were given:

```bash
curl -fsSL https://raw.githubusercontent.com/codewithvivek19/pg-crm-demo/main/deploy/oracle/setup-openwa.sh | sudo bash -s -- <OPENWA_API_KEY>
```

At the end it prints the **OpenWA URL**, like `https://openwa-152-67-1-2.sslip.io`.

## 5. Connect the CRM (5 minutes)

1. On Render, service `pg-crm-demo` → **Environment**:
   - `WHATSAPP_PROVIDER` = `openwa`
   - `OPENWA_URL` = the URL from step 4
   - `OPENWA_API_KEY` = the same key
2. After the redeploy, open the CRM → **Integrations → WhatsApp → OpenWA → Connect WhatsApp**.
3. On the spare phone: WhatsApp → **Linked devices → Link a device** → scan the QR.
4. **Run a live test** with your own number.

## Day to day

- OpenWA restarts by itself after a VM reboot, and stays linked.
- Logs: `sudo docker logs -f openwa-api`
- Update OpenWA: run the install command again. The WhatsApp login is kept.
- If the phone is off for more than about 14 days, WhatsApp unlinks it; scan the QR again.
