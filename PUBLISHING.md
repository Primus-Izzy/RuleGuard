# Publishing RuleGuard on the Google Workspace Marketplace

This guide takes RuleGuard from this repository to a public listing on the
[Google Workspace Marketplace](https://workspace.google.com/marketplace). Steps 1 to 3 are done once
per Google account; the rest once per add-on. Google's reference:
[Publish an add-on](https://developers.google.com/workspace/add-ons/how-tos/publish-add-on-overview),
[Configure the Marketplace SDK](https://developers.google.com/workspace/marketplace/enable-configure-sdk),
[Create a store listing](https://developers.google.com/workspace/marketplace/create-listing).

**OAuth verification needed:** yes, sensitive-scope verification (free; Google asks for a demo video and it typically takes up to about 10 days).
Check the classification Google shows for each scope on the consent screen's Data Access page; it is authoritative.

## 1. Prepare your computer (once)

1. Install [Node.js](https://nodejs.org) 22 or later and [Git](https://git-scm.com).
2. Turn on the Apps Script API for your Google account: <https://script.google.com/home/usersettings>.
3. In this folder: `npm install`, then `npm run deploy -- login` (opens a browser to sign in).

## 2. Website and domain (once for all add-ons)

The listing needs a homepage, privacy policy, terms of service and support URL. They are already
written for RuleGuard and served by GitHub Pages:

| Page | URL |
|---|---|
| Homepage | https://primus-izzy.github.io/RuleGuard/ |
| Privacy policy | https://primus-izzy.github.io/RuleGuard/privacy.html |
| Terms of service | https://primus-izzy.github.io/RuleGuard/terms.html |
| Support | https://github.com/Primus-Izzy/RuleGuard/issues |

They are published from the `Primus-Izzy.github.io` repository (Settings > Pages > Deploy from
branch `main`, folder `/`). For the OAuth consent screen, Google must see that you own the domain:
in [Google Search Console](https://search.google.com/search-console) add the URL-prefix property
`https://primus-izzy.github.io/`, choose *HTML file* verification, and put the downloaded file in `publish/site-extra/` of
the GSheet-Addons repository (the website is rebuilt from that repository each time it is published,
so a file committed straight to `Primus-Izzy.github.io` would be removed). Once the website has been
published again with the file, press Verify. One verification covers all add-ons.

## 3. Create the Apps Script project

```bash
npm run deploy -- setup
npm run deploy -- push
```

`setup` creates a standalone Apps Script project called "RuleGuard" and writes `.clasp.json`
(keep it; it is ignored by git). To try the add-on before publishing: `npm run deploy -- open`, then
in the Apps Script editor **Deploy > Test deployments > Install**, open any spreadsheet and use
**Extensions > RuleGuard**.

## 4. Google Cloud project

1. In the [Google Cloud console](https://console.cloud.google.com/projectcreate) create a project
   named `ruleguard`. Note its **project number** (Dashboard).
   Publishing needs this *standard* project; the default one Apps Script creates cannot be used.
2. In the Apps Script editor: **Project Settings > Google Cloud Platform (GCP) Project > Change
   project**, paste the project number, and confirm.

## 5. OAuth consent screen (Google Auth Platform)

In the Cloud console open **Google Auth Platform** (formerly *OAuth consent screen*):

- **Branding**: App name `RuleGuard` (50 characters max, must not contain "Google"); user support
  email; app logo `docs/assets/logo-120.png`; app homepage, privacy policy and terms links from the
  table above; authorized domain `primus-izzy.github.io`; developer contact email.
- **Audience**: User type **External**, then **Publish app** so the status is *In production* (an app
  left in *Testing* or set to *Internal* is a common rejection reason).
- **Data access**: add exactly these scopes (the same list as `src/appsscript.json`):

| Scope | What users see | Justification to paste |
|---|---|---|
| `https://www.googleapis.com/auth/script.container.ui` | Display and run third-party web content in prompts and sidebars inside Google applications | Shows the RuleGuard menu, the Validation Manager sidebar, the Help dialog and confirmation messages inside Google Sheets. |
| `https://www.googleapis.com/auth/spreadsheets.currentonly` | View and manage the spreadsheet you use the add-on in | Reads and changes data validation rules, reads cell values for the audit, and creates the Validation Templates, Cascading Data and Validation Audit sheets in the spreadsheet where the add-on is used. It cannot access any other file. |

- **Verification**: submit the app for verification. Record a short screen video (unlisted YouTube
  link) that shows installing RuleGuard, the consent screen with the scopes above, and each feature
  that uses them.
  You can configure the Marketplace listing while verification is pending, but cannot publish until
  it is approved.

## 6. Google Workspace Marketplace SDK

1. **APIs & Services > Library**: enable **Google Workspace Marketplace SDK**.
2. Create a version to publish:
   ```bash
   npm run deploy -- release "RuleGuard 1.1.0"
   ```
   It prints the **Script ID** and **version number**.
3. Marketplace SDK > **App Configuration**:
   - App visibility: **Public**. This choice is permanent.
   - Installation settings: Individual + Admin install.
   - App integration: **Google Workspace add-on > Editor add-on > Sheets add-on**: enter the Script
     ID and the version number.
   - OAuth scopes: the same scopes as in step 5.
   - Developer information: name, website `https://primus-izzy.github.io/RuleGuard/`, email.
4. Marketplace SDK > **Store Listing**:

| Field | Value |
|---|---|
| App name | RuleGuard |
| Short description (200 characters max) | See every data validation rule on a sheet, reuse rules as templates, build dependent dropdowns, and find cells that break their rules. |
| Detailed description | the `description` text in `marketplace.json` (copy below) |
| Category | Utilities |
| Application icon 128x128 | `docs/assets/icon-128.png` |
| Application icon 32x32 | `docs/assets/icon-32.png` |
| Card banner 220x140 | `docs/assets/banner-220x140.png` |
| Screenshots (1280x800) | `docs/assets/screenshot-1.png`; add real screenshots from your own spreadsheets too |
| Terms of service URL | https://primus-izzy.github.io/RuleGuard/terms.html |
| Privacy policy URL | https://primus-izzy.github.io/RuleGuard/privacy.html |
| Support URL | https://github.com/Primus-Izzy/RuleGuard/issues |

Detailed description to paste:

```text
RuleGuard gives Google Sheets data validation a control panel. The sidebar lists every rule on the current sheet, grouped into ranges, with a plain-language description and whether invalid data is rejected or only flagged. Remove single rules or clear all rules on a sheet.

Create list, number range, date range and email rules for any range, or save rules as templates in a Validation Templates sheet. Six starter templates are included, and templates can also check text length or use a custom formula.

Build dependent (cascading) dropdowns from two columns of a Cascading Data sheet: choose a country and the city cell on the same row offers only that country's cities. Child values that no longer fit are cleared automatically, and pairs can be chained for three or more levels.

The audit checks every filled cell of a sheet against its rule, including rules that only show a warning, and lists the cells that break them. The full report can be written to a Validation Audit sheet.

RuleGuard only works with the spreadsheet you open it in. Your data stays in that spreadsheet and is never sent anywhere.

Features:
- List every data validation rule on a sheet, grouped into ranges
- Create list, number range, date range and email rules
- Reusable templates, including text length and custom formula rules
- Dependent (cascading) dropdowns that update when the parent value changes
- Multi-level dropdown chains such as Country > City > Department
- Audit that finds cells breaking their rules, with a report sheet
- Unique values of a range turned into a dropdown list in one click
- Remove a rule or clear all rules on a sheet, with confirmation
- Use selected cells to fill range fields
- Setup and the audit report never overwrite a sheet that already holds your data

How to use:
1. Open a spreadsheet and choose Extensions > RuleGuard > Setup Templates.
2. Choose Extensions > RuleGuard > Open Validation Manager to open the sidebar.
3. Review the current sheet's rules on the Rules tab.
4. Create a rule or save a template on the Create tab, and apply templates on the Templates tab.
5. Put parent/child pairs in the Cascading Data sheet and create a dependent dropdown on the Cascading tab.
6. Run the audit on the Audit tab, or choose Extensions > RuleGuard > Audit Validation for a report sheet.

RuleGuard is free and open source: https://github.com/Primus-Izzy/RuleGuard
```

5. Press **Publish**. Google reviews the listing (and the OAuth verification if needed) and emails
   you the result.

## 7. Releasing updates

```bash
npm test && npm run test:ui
npm run deploy -- release "What changed"
```

Then change the version number on the Marketplace SDK **App Configuration** page and save. Do not
create a new *deployment* for updates; editor add-ons are published by version number.
