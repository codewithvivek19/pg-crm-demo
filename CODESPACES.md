# Run the CRM free on GitHub Codespaces

No laptop power or server needed. Your free GitHub account gives about 60 hours a month on the 2-core machine this uses.

## One-time setup (5 minutes)

1. **Add your Bolna key as a secret.** Go to **github.com/settings/codespaces**:
   - Under **Codespaces secrets**, click **New secret**.
   - Name: `BOLNA_API_KEY`. Value: your Bolna key (starts with `bn-`).
   - Repository access: choose **pg-crm-demo**. Click **Add secret**.
   - Optional: add `DASHBOARD_PASSWORD` the same way to pick your own dashboard password.
2. **Make it stay on longer.** On the same page, set **Default idle timeout** to **240 minutes** (the maximum) and save.

## Start it

1. Open **github.com/jishudutta750/pg-crm-demo**.
2. Click the green **Code** button → **Codespaces** tab → **Create codespace on main**.
3. A VS Code window opens in your browser. The first start takes **5–10 minutes** while it builds WhatsApp (OpenWA). Later starts take about a minute.
4. When it's ready, the terminal at the bottom shows your links and the dashboard password. To see them again, type `cat LINKS.txt` in the terminal.
5. If it shows the ⚠ line about ports: open the **PORTS** tab next to the terminal, right-click **3000**, choose **Port Visibility → Public**.

## Connect WhatsApp (first time only)

Open the **Connect WhatsApp** link, log in (any username + the password), press **Connect WhatsApp**, and scan the QR code with the phone that should send messages: **WhatsApp → Settings → Linked devices → Link a device**. It stays linked when the codespace stops and starts again.

## On demo day

- Open the codespace about **10 minutes before** the meeting: github.com → your repo → **Code → Codespaces** → click your codespace's name.
- Keep the browser tab with the codespace open during the meeting.
- Share the **Enquiry form** link with the client. It works on any phone, anywhere.

## Good to know

- It **stops after being idle** (up to 4 hours). Leads and the WhatsApp link are kept; just open it again.
- The link changes only if you delete the codespace and create a new one.
- To see what's happening: `tail -f /tmp/crm-start.log`, or `docker logs -f pg-crm`.
- When the client signs, move to an always-on server (see `HOSTING.md`). Same files.
