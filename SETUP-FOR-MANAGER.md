# Track your boss's meetings in the same sheet (easiest way)

**Total time: about 10 minutes, done once.**
He uses **your** sheet. Nothing is installed on his laptop, and Slack needs no setup for him.

### Why he needs his own copy of the flow
Your flow only runs for meetings **you** get Gemini notes for. His meetings without you would be missed.
So he gets a copy of your flow. It already writes into **your** sheet, so his meetings land in the same place.

---

## You do this (3 minutes)

**1. Give him access to the sheet**
- Open the tracker sheet and click **Share**.
- Type his email, choose **Editor**, and click **Send**.

**2. Give him access to the roll-up doc and Gemini Notebook**
- Do the same **Share → Editor** for the roll-up Google Doc and the Gemini Notebook "RemoteStar Meetings – TEST". The flow writes to those too.

**3. Send him a copy of your flow**
- Open your flow: https://studio.workspace.google.com/workflow/a2d1e3371dfaf6b9eabb89950e3242fae
- Click the **share icon** at the top.
- Change **Private** to the RemoteStar option.
- Click **Copy Link** and send the link to him.

## He does this (5 minutes, on his laptop, logged in to his work Gmail)

**4. Make his copy of the flow**
- Open the link you sent and click **Make a copy**.
- Check that Step 1 says **Notes by Gemini** and **All meetings**.
- Click **Save changes**, then **Turn on**.

**5. Turn on Gemini notes for his meetings**
- Open **Google Calendar → ⚙️ Settings → Take notes with Gemini** and choose **automatically**.

## Done ✅
After each of his meetings:
- Rows appear in **Daily Updates**.
- **Team Tracker**, **Weekly Roll Up** and **Monthly Roll Up** update within 5 minutes.
- Everyone with a task gets a Slack DM. This works automatically because the Slack bot lives in the sheet.

**If you're both in the same meeting:** both flows add the same rows. The script notices this, so the tracker shows the meeting once and nobody gets two DMs.

**Afterwards:** once he has made his copy, you can set your flow back to **Private**.

---

### Optional: test it (5 minutes)
He holds a short Meet call with Gemini notes on and says something like "Rahul, send the report by Friday".
About 10 minutes later, check that:
- Rahul's row is in **Daily Updates**;
- Rahul got a Slack message.
