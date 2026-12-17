<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/redmine-friendly/brand/main/assets/logos/logo-dark.svg">
  <img alt="Redmine Friendly" src="https://raw.githubusercontent.com/redmine-friendly/brand/main/assets/logos/logo-light.svg" width="260">
</picture>

# Redmine Friendly Theme

A clean, modern theme for Redmine 6 and 7 with sidebar navigation, coloured status pills and issue cards on phones.

[![Release](https://img.shields.io/github/v/release/redmine-friendly/redmine_friendly_theme?color=C93630)](https://github.com/redmine-friendly/redmine_friendly_theme/releases/latest)
![Redmine 6.0, 6.1 and 7.0](https://img.shields.io/badge/Redmine-6.0%20%7C%206.1%20%7C%207.0-142B49)
[![License: GPL-2.0](https://img.shields.io/github/license/redmine-friendly/redmine_friendly_theme?color=52647A)](LICENSE)

**[Documentation](https://redmine-friendly.github.io/theme/)**: installation, usage and settings with screenshots.

It makes Redmine comfortable for people outside IT. It is pure CSS and JavaScript on top of Redmine core: it never patches core files, needs no plugin and stores nothing in the database.

![Issue list with sidebar navigation, coloured status pills, assignee avatars and highlighted due dates](https://raw.githubusercontent.com/redmine-friendly/redmine_friendly_theme/main/docs/images/issue-list.png)

<table>
  <tr>
    <td width="33%"><a href="https://github.com/redmine-friendly/redmine_friendly_theme/blob/main/docs/screenshots.md#issue-detail"><img alt="Issue detail with properties, description and related issues" src="https://raw.githubusercontent.com/redmine-friendly/redmine_friendly_theme/main/docs/images/issue-detail.png"></a><br>Issue detail</td>
    <td width="33%"><a href="https://github.com/redmine-friendly/redmine_friendly_theme/blob/main/docs/screenshots.md#issue-form"><img alt="Issue edit form with the properties in a panel on the right" src="https://raw.githubusercontent.com/redmine-friendly/redmine_friendly_theme/main/docs/images/issue-form.png"></a><br>Issue form</td>
    <td width="33%"><a href="https://github.com/redmine-friendly/redmine_friendly_theme/blob/main/docs/screenshots.md#my-page"><img alt="My page with a greeting and lists of issues in cards" src="https://raw.githubusercontent.com/redmine-friendly/redmine_friendly_theme/main/docs/images/my-page.png"></a><br>My page</td>
  </tr>
  <tr>
    <td width="33%"><a href="https://github.com/redmine-friendly/redmine_friendly_theme/blob/main/docs/screenshots.md#projects"><img alt="Project list as three cards with bookmark stars" src="https://raw.githubusercontent.com/redmine-friendly/redmine_friendly_theme/main/docs/images/projects.png"></a><br>Projects</td>
    <td width="33%"><a href="https://github.com/redmine-friendly/redmine_friendly_theme/blob/main/docs/screenshots.md#project-overview"><img alt="Project overview with a progress bar, team members and subprojects" src="https://raw.githubusercontent.com/redmine-friendly/redmine_friendly_theme/main/docs/images/project-overview.png"></a><br>Project overview</td>
    <td width="33%"><a href="https://github.com/redmine-friendly/redmine_friendly_theme/blob/main/docs/screenshots.md#calendar"><img alt="Month calendar with issues coloured by status" src="https://raw.githubusercontent.com/redmine-friendly/redmine_friendly_theme/main/docs/images/calendar.png"></a><br>Calendar</td>
  </tr>
</table>

Click a picture to enlarge it. [All screenshots](https://github.com/redmine-friendly/redmine_friendly_theme/blob/main/docs/screenshots.md) also show the Gantt chart, search, administration, login and the phone layout.

The pictures show the theme alone, without any plugin, with demo data.

## Features

- New visual layer for all core pages: issues list, issue detail and form, My page, projects, project overview, calendar, Gantt, activity, search results, administration, login.
- Left sidebar navigation with projects, bookmarks and saved queries; bottom bar instead of the sidebar on phones.
- Issue list with status pills, priority marks, assignee avatars and highlighted due dates; issue cards instead of a table below 900 px.
- Project list as cards with bookmark stars; project overview as a grid of cards.
- All colours, radii and fonts are CSS variables (`--rf-*`), so the theme is easy to rebrand.
- Bundled Figtree font, no external requests (no CDN, no web font service).
- Progressive enhancement: when the theme script does not load, pages stay fully usable in the classic Redmine look.
- Texts added by the theme follow the Redmine interface language (English and Czech).

## Requirements

- Redmine 6.0, 6.1 or 7.0; tested on 6.1.5 and 7.0.4

No gems, no migrations and no build step.

## Download

Get the latest release zip (`redmine_friendly_theme-X.Y.Z.zip`) from the [releases page](https://github.com/redmine-friendly/redmine_friendly_theme/releases/latest). The zip contains the directory `redmine_friendly` with the runtime files only (stylesheets, script, fonts). Alternatively clone this repository; a release is a tag `vX.Y.Z`.

## Installation

Redmine picks a theme by its directory name. The directory must be named exactly `redmine_friendly`, and since Redmine 6 themes live in `REDMINE_ROOT/themes/` (not in `public/themes/`).

1. Unpack the release zip into `REDMINE_ROOT/themes/`, or clone the repository under the right name:

   ```sh
   cd REDMINE_ROOT/themes
   git clone https://github.com/redmine-friendly/redmine_friendly_theme.git redmine_friendly
   ```

2. Precompile assets if your installation does so (a production installation normally does):

   ```sh
   bundle exec rake assets:precompile RAILS_ENV=production
   ```

3. Restart Redmine.

## Activation

1. Sign in as an administrator.
2. Go to Administration > Settings > Display.
3. Choose **Redmine friendly** in the *Theme* field and save.

The theme applies to all users at once.

## Configuration

The theme has no settings screen. Colours and other tokens are CSS variables with the `--rf-` prefix, defined in `:root` at the top of `stylesheets/application.css`. Override only the ones you want to change in a stylesheet that loads after the theme:

```css
:root {
  --rf-accent: #0d9488;       /* buttons, active items, focus */
  --rf-accent-hover: #0f766e;
  --rf-accent-soft: #ccfbf1;  /* background of active items */
  --rf-accent-border: #99e2d8;
  --rf-link: #0f766e;         /* links and hovered text */
  --rf-link-hover: #115e59;

  --rf-st1-fg: #0369a1; --rf-st1-bg: #e0f2fe; /* New */
  --rf-st2-fg: #0d9488; --rf-st2-bg: #ccfbf1; /* In Progress */
  --rf-st3-fg: #b45309; --rf-st3-bg: #fef3c7; /* Feedback */
  --rf-st4-fg: #15803d; --rf-st4-bg: #dcfce7; /* Resolved */
  --rf-st5-fg: #64748b; --rf-st5-bg: #f1f5f9; /* Closed and others */
  --rf-err-fg: #dc2626; --rf-err-bg: #fee2e2; /* Rejected, errors */
}
```

Editing `application.css` directly works too, but the change is lost with the next update of the theme.

### Status colours

Which colour a status gets is decided in two places, because Redmine exposes different data on different pages:

| Where | Decided by | Default mapping |
|---|---|---|
| Issue list, calendar | status ID (row class `status-N`) | 1 New blue, 2 In Progress dark blue, 4 Feedback amber, 3 Resolved green, 6 Rejected red, 5 and others grey |
| Search results | beginning of the status name (English or Czech) | the same colours by name |

The IDs match the default Redmine data. For your own statuses add a rule after the theme:

```css
/* issue list and calendar: status with ID 7 in amber */
html.rf tr.issue.status-7 td.status[data-rf-st]::before,
.cal div.issue.status-7 { background: var(--rf-st3-bg); color: var(--rf-st3-fg); }

/* search results: status whose name starts with "Testing" in amber */
#search-results .rf-st[data-rf-st^="Testing" i] { background: var(--rf-st3-bg); color: var(--rf-st3-fg); }
```

## Companion plugin

The theme works on its own, but it is meant to be installed together with [Redmine Friendly Support](https://github.com/redmine-friendly/redmine_friendly_support). A theme can only change how pages look; the plugin adds what needs a server: the quick issue popup behind the "New issue" button, the issue detail drawer, inline editing, pinned issues and live search. Without the plugin these places fall back to the standard Redmine behaviour and nothing breaks.

## Recommended editor

For WYSIWYG editing the recommended editor is CKEditor 5 from the plugin [redmine_ckeditor5](https://github.com/redmine-friendly/redmine_ckeditor5) (needs Redmine 6.1 or newer). The theme styles its toolbar, panels and content, so the editor matches the rest of the page and the text looks the same while editing and after saving. The plugin's "UI color" setting has no effect with this theme; change the editor colours through the `--rf-*` variables instead.

The theme does not depend on it: the standard Redmine text formatting (CommonMark, Textile) works as well.

## Works well with

None of these is required; the theme styles them when they are installed.

- [additional_tags](https://github.com/alphanodes/additional_tags) (with [additionals](https://github.com/alphanodes/additionals)): issue tags are shown as pills in the issue list and on the issue page.
- [redmine_searchable_selectbox](https://github.com/farend/redmine_searchable_selectbox): searchable select boxes follow the colours and shapes of the theme.

## Upgrade

Replace the `themes/redmine_friendly` directory with the new version, precompile assets again and restart Redmine.

## Uninstallation

Choose another theme in Administration > Settings > Display, delete `themes/redmine_friendly`, precompile assets and restart. The theme leaves no data behind.

## How it works

- Since version 6, Redmine lets a theme's `application.css` and `responsive.css` replace the core files of the same name. Both theme files therefore start with `@import url(/application.css);` and `@import url(/responsive.css);`, which the asset pipeline rewrites to the fingerprinted core files during precompilation. Do not remove these lines: without them pages render with no core styles.
- `javascripts/theme.js` adds the class `rf` to `<html>` on its first line and all layout changes are gated by that class. If the script does not run, nothing is hidden or moved.
- The script consists of independent modules (navigation, issue list, issue detail, issue form, My page, projects, mobile bar). A module that fails does not stop the others.
- The stylesheets and the script are plain files: vanilla CSS and ES2020, no transpiler, no bundler.

## Related projects

- [Redmine Friendly Support](https://github.com/redmine-friendly/redmine_friendly_support): the companion plugin, meant to be installed together with the theme (see [Companion plugin](#companion-plugin)).
- [redmine_ckeditor5](https://github.com/redmine-friendly/redmine_ckeditor5): the recommended WYSIWYG editor (see [Recommended editor](#recommended-editor)).
- [Redmine Friendly Checklists](https://github.com/redmine-friendly/redmine_friendly_checklists): issue checklists.
- [Redmine Friendly My Work](https://github.com/redmine-friendly/redmine_friendly_my_work): a personal workspace.
- [Redmine Friendly Recurring Tasks](https://github.com/redmine-friendly/redmine_friendly_recurring_tasks): recurring issues.

The last three are independent plugins that work with any theme.

## Development

Tests run in Node.js (20 or newer) with jsdom against static HTML fixtures of Redmine pages filled with demo data:

```sh
npm install
npm test
```

`test/smoke/` holds an optional Playwright smoke test for a running instance.

## Contributing

Bug reports and ideas are welcome in [issues](https://github.com/redmine-friendly/redmine_friendly_theme/issues). Please read the [contributing guide](https://github.com/redmine-friendly/.github/blob/main/CONTRIBUTING.md) first.

## License

GNU General Public License v2, see `LICENSE`. The bundled Figtree font is licensed under the SIL Open Font License 1.1, see `fonts/OFL.txt`. Copyright notice in `NOTICE`.

---

Part of the [Redmine Friendly](https://github.com/redmine-friendly) ecosystem.
