# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/), versions follow [SemVer](https://semver.org/). Until 1.0.0 the look and behaviour may still change.

## [Unreleased]

## [0.12.0] - 2026-12-17

### Added

- Support for Redmine 7.0: the sidebar, account links, header, Gantt chart, calendar and quick search work with its new page structure. The look on Redmine 6 does not change.

### Fixed

- Editing an issue on a phone: the form has one column. Before, the Subject and Description fields were only a few pixels wide, on Redmine 6 as well.

## [0.11.1] - 2026-12-16

### Fixed

- Texts added by the theme (navigation, menus, the greeting and date on My page, project cards, times in the issue panel) were in Czech in every language. They are now in Czech in the Czech interface and in English in all other languages.

## [0.11.0] - 2026-12-16

### Changed

- New default colours. Buttons and active items are navy `#142b49` instead of indigo, soft backgrounds are blue-grey and the active tab has a coral underline. The In Progress status is dark blue on a stronger blue background; the other status, priority and due date colours stay the same.
- Links and hovered text have their own variables `--rf-link` and `--rf-link-hover`. **If you override `--rf-accent`, set `--rf-link` and `--rf-link-hover` as well**, otherwise links stay blue.
- New variable `--rf-accent-2` for the decorative accent.

### Fixed

- Long text without spaces (JSON, paths, tokens) in descriptions, comments and wiki pages wraps and no longer overflows the card.

## [0.10.0] - 2026-10-20

First public release.

- Visual layer for the core pages of Redmine 6: issues list, issue detail and form, My page, projects, project overview, calendar, Gantt, activity, search results, administration and login.
- Sidebar navigation on desktop, bottom bar and issue cards on phones.
- Status pills, priority marks, assignee avatars and due date highlighting in the issue list and calendar.
- Search results as a card with clean excerpts, a project label and the issue status as a coloured pill; closed issues are muted and struck through.
- Colours, radii and fonts as `--rf-*` CSS variables; bundled Figtree font.
