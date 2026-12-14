# Deviation Copilot for Jira

A Forge prototype for pharma QA teams. It scores deviation work items, shows example investigation steps, searches the project for keyword matches, and can create a linked CAPA task. It does not determine whether two deviations share a root cause or enforce the Minor-risk CAPA rule.

Built for Atlassian Codegeist 2026.

![Deviation Copilot panel on a deviation work item](docs/panel.png)

## The problem

A deviation in a GMP plant (a batch out of specification, an environmental monitoring excursion, a sealing fault) has to be triaged consistently. Teams need to record risk, follow their procedures, and review prior events. Those checks are often spread across spreadsheets and email.

## What the app does today

On a Jira work item, the panel can:

- **Score.** Severity, occurrence and detection pickers produce an RPN and a risk band (Minor / Major / Critical).
- **Show example steps.** The app lists its configured steps for that risk band. They are guidance, not a site-specific validated SOP.
- **Flag patient-safety terms.** A keyword check on issue text can show a warning. It is a prompt to escalate, not a regulatory determination.
- **Search similar work.** Searches other work items in the project using terms from the summary. Results are keyword matches, not validated repeat or root-cause findings, and may include CAPA tasks. No results only means none matched those terms.
- **Create a CAPA task.** Creates a Jira Task with a CAPA-prefixed summary and relates it to the source work item.

**Important limitation:** The current app does not enforce the Minor SOP rule that a CAPA should be created only when the trend shows a repeat. The Create CAPA action is not gated on the search result, and a keyword match is not proof of a repeat. Do not rely on the app to enforce that procedure.

## Ask it instead of clicking (Rovo agent)

The app also ships a Rovo agent, "Deviation Triage", with three actions:

- `list-deviations` - list open work items in a project.
- `score-deviation` - return an RPN, risk band and example steps for a work item.
- `find-repeats` - search for earlier work items matching summary keywords.

The agent returns action results for review; it does not make regulatory conclusions.

![Deviation Triage Rovo agent scoring a work item](docs/rovo-agent.png)

## How it is built

- Forge, UI Kit (`@forge/react`), Node 24 runtime.
- `jira:issuePanel` renders the panel on the work item; `jira:adminPage` renders settings.
- One resolver (`src/index.js`) exposes `assess`, `findSimilar` and `createCapa`.
- `rovo:agent` declares the Deviation Triage agent, with three action modules.
- Jira REST calls go through `@forge/api` with a tagged `route` template.
- Scopes: `read:jira-work`, `write:jira-work`. No external services; data remains in Jira.

## Install it from the installation link

The app is shared through a Forge installation link, so a Jira admin can install it on any site without the CLI:

https://developer.atlassian.com/console/install/a73a4abd-c67b-4384-a916-d2a9e849fa0b?signature=AYABeMX%2B5ODFdGL3aBVodCi05tUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBYE2KWv9mr7%2F5fzSGpzKNkwAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJKSw1yvH6mBuYjk8AIBEIA7tY7HTOepOa99L6Jbr3NhgQdHEzkjW%2FypMLbK6bmeS7cNnXII9bQ7OpKjG%2FxJM5DZzXycuGpbWISXApcAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFbTZAjUS1919VxhB59v1BIAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMDts8jsNF2C059QjxAgEQgDsteiQY7OTHG0vOBt8JbSQ%2BBnOvHmYIB7KGh1NcWWtnDbduOX4ycFEk9%2F77ZcvpJkvlEO%2FbH9Q85CWAUAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAX4YPS3idLXXpdHUNxI2khIAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzfwiAFatDM8eAznMkCARCAO%2BkZ53nwvBH4mskvV7Scx8P4tJnuQpwxmmJJjs%2FeDXuv3%2Bw0Ns1QDZODs6sx28y%2BhjVoCHaDbsbnyPCRAgAAAAAMAAAQAAAAAAAAAAAAAAAAAPVHwt2yuJV76O2sWD7gJ67%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJUFSCZkMoW9XbUpUztMWYKCAxzq6d%2FaPiSXCmN9e6TIpOAQW2Dw%2B8ZfWJ5XjLhxi5o9fnei2%2FE0G%2F%2B7Am45ba6Ra4%3D&product=jira

Pick the site, install it on Jira, then open a work item in a project with deviations. The panel is hidden by default: use the apps button under the work item title to open Deviation Copilot, then use its "..." menu and "Show for all work items" to pin it. To use the Rovo agent, open Ask Rovo beside the work item and select "Deviation Triage".

## Run it on your own site

```
npm install
forge register          # creates your own app id
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product Jira
```

## Demo data

The screenshots and video use a throwaway Jira site with synthetic deviations. No real company, batch, patient or product data is used anywhere in this repo.

## License

MIT, see LICENSE.
