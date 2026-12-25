# How to set this up for your boss (easy steps)

**Total time: about 25–30 minutes, done once.** After that it runs by itself forever.

**Nothing is installed on his laptop.** Everything runs inside his Google account, online. You just need his laptop open in **Chrome**, logged in to **his work Gmail**.

---

## Part 1: Give him his own copy of the sheet (5 minutes)

1. On **your** laptop, open your tracker sheet.
2. Click the green **Share** button (top right).
3. Type your boss's email, choose **Viewer**, then click **Send**.
4. Now go to **his** laptop. Open the sheet from the email he got.
5. Click **File → Make a copy**.
6. Name it **Team Delivery Tracker**, then click **Make a copy**.
   - Don't tick "Share with the same people".
   - A new sheet opens. **This is his sheet from now on.** Use only this one.
7. In his sheet, open the **Daily Updates** tab (bottom of the screen).
   - Select row 2 down to the last row. Right click → **Delete rows**.
   - Keep row 1 (the headings).
8. Open the **Team Tracker** tab.
   - In boxes **A5, A6, A7…**, type the first names of his team, one per box.
   - Delete any old names he doesn't need.

## Part 2: Switch on the tracker (3 minutes)

1. Press **F5** to reload the sheet. Wait about 10 seconds.
2. Two new menus appear at the top: **Tracker** and **Slack**.
3. Click **Tracker → Turn on auto-refresh**.
4. Google shows a permission window. Click:
   **Continue → his account → Advanced → Go to … (unsafe) → Allow**
   - "unsafe" only means Google hasn't reviewed this small script. It's his own copy, so it's fine.
5. Done. The **Team Tracker**, **Weekly Roll Up** and **Monthly Roll Up** tabs now update by themselves every 5 minutes.

## Part 3: Connect Slack (3 minutes)

1. On **your** laptop, open **api.slack.com/apps**.
2. Click **RemoteStar Task Bot**, then **OAuth & Permissions**. Copy the long code that starts with **xoxb-**.
3. Send it to your boss **privately** (a personal DM). Never post it in a group.
4. In **his** sheet, click **Slack → 1. Connect Slack**. Paste the code and click **OK**.
5. Click **Slack → 2. Send ME a test message**.
   - He should get a Slack message from the bot. If he does, Slack works.

## Part 4: Give him a copy of your meeting robot (5–10 minutes)

This is the part that reads Gemini notes after each meeting and writes into his sheet. You **don't** need to build it again. Studio can share a copy.

**On your laptop:**
1. Open your flow "RemoteStar Daily Roll Up – TEST" in Studio.
2. Click the **share icon** (top bar, next to the zig-zag icon). A window called **Share a copy** opens.
3. Change **Private** to the option that lets people in RemoteStar make a copy.
4. Click **Copy Link** and send the link to your boss.

**On his laptop:**
5. He opens the link and clicks **Make a copy**. The flow is now in **his** Studio.
6. His copy still points at **your** files, so he must change 3 steps to **his** files:
   - **Step 3 "Add to a doc":** pick **his** roll-up doc (or delete this step if he doesn't want a doc).
   - **Step 4 "Add a source to Gemini Notebook":** pick **his** notebook (or delete this step).
   - **Step 8 "Add a row":** pick **his** sheet → **Daily Updates** tab → **After last data row**.
7. Click **Save changes**, then switch the flow **ON**.
8. Optional: once he has his copy, set your flow back to **Private**.

## Part 5: Turn on Gemini notes for his meetings (2 minutes)

1. Open **Google Calendar → ⚙️ Settings**.
2. Find **Take notes with Gemini** and choose **automatically**.
   - For meetings someone **else** creates, that person must also have Gemini notes on. Otherwise no notes reach your boss, and nothing gets filled.

## Part 6: Stop double Slack messages (1 minute) ⚠️

If **both** your sheet and his are connected to Slack, people get **two** messages after a shared meeting.
Let only **his** sheet send messages. To disconnect yours:

1. In **your** sheet, click **Extensions → Apps Script**.
2. Click ⚙️ **Project Settings** (left side) and scroll to **Script Properties**.
3. Delete **SLACK_BOT_TOKEN** and click **Save**.

## Part 7: Test it (10 minutes)

1. Your boss holds a short 3-minute Meet call with one teammate, with **Gemini notes on**.
2. In the call he says something like: "Rahul, please send the report by Friday."
3. Wait about 10 minutes after the call ends, then check:
   - ✅ **Daily Updates** has new rows
   - ✅ **Team Tracker** has a new date column
   - ✅ Rahul got a Slack message with his task

If all three happened, the setup is finished. 🎉

---

### Good to know
- **Never delete rows in Daily Updates.** All the other tabs are built from it.
- People from outside the company (clients) also show up in the sheet. They just don't get Slack messages, which is fine.
- If the AI misses someone's task, the script reads the Gemini notes itself and finds it.
- If someone had no task in the meeting, they get no message.
