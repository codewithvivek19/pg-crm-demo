# Put the CRM online (about 30 minutes)

This runs the CRM and WhatsApp (OpenWA) on a small cloud server instead of your laptop. Your Mac only needs Terminal.

## 1. Create a server on DigitalOcean (10 minutes)

1. Sign up at **digitalocean.com**. It needs a card. New accounts get some free credit; check how much your signup page shows.
2. Click **Create → Droplets** and choose:
   - **Region:** Bangalore (BLR1)
   - **Image:** Ubuntu 24.04 (LTS)
   - **Size:** Basic → Regular → **2 GB RAM / 1 CPU** (about $12 a month, billed by the hour)
   - **Authentication:** Password. Type a strong root password and save it somewhere.
3. Click **Create Droplet**. After about a minute it shows an **IP address** like `139.59.12.34`. Copy it.

## 2. Send the CRM to the server (2 minutes)

In Terminal on your Mac, replace `YOUR-IP` with the droplet's IP:

```
scp ~/Downloads/pg-crm-demo.zip root@YOUR-IP:/root/
```

- Type `yes` if it asks "Are you sure you want to continue connecting".
- Enter the root password. Nothing appears while you type it; that's normal.
- If you downloaded the zip more than once, the file may be called `pg-crm-demo (1).zip`. Use that name instead.

## 3. Run the setup (10–15 minutes, mostly waiting)

```
ssh root@YOUR-IP
```

Enter the password again. You're now typing on the server. Run:

```
python3 -m zipfile -e pg-crm-demo.zip . && bash pg-crm-demo/setup-server.sh
```

Leave it running. When it finishes, it prints your links and the **dashboard password**. Copy them.

## 4. Connect WhatsApp (2 minutes)

1. Open `http://YOUR-IP/whatsapp` in your browser and log in. Any username works; use the password from step 3.
2. Press **Connect WhatsApp** and wait for the QR code (up to a minute).
3. On the phone with the sending number: **WhatsApp → Settings → Linked devices → Link a device**, then scan.
4. The page changes to **Connected**.

## 5. Test it

Open `http://YOUR-IP/enquiry` on your phone (it works from anywhere now), fill it in with a **different** number than the WhatsApp one, and watch `http://YOUR-IP` on your laptop.

## Good to know

- **Your laptop can be off.** The server keeps running 24/7.
- **Your settings** are in `/root/pg-crm-demo/.env` on the server. To change something:
  ```
  ssh root@YOUR-IP
  nano pg-crm-demo/.env          # edit, then Ctrl+O, Enter, Ctrl+X to save
  cd pg-crm-demo && docker compose -f docker-compose.server.yml restart
  ```
- **To update the CRM** with a new zip: repeat steps 2 and 3. Your leads and WhatsApp link are kept.
- **To stop paying:** delete the droplet in DigitalOcean after the demo. Billing stops then.
- The links use `http://` and an IP address. For the real launch, point a domain at it and add HTTPS.
