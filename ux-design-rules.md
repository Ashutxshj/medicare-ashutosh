# UX Design Rules — MediCare

Use this guide with [ui-design-rules.md](./ui-design-rules.md), [arch.md](./arch.md), and [agent.md](./agent.md). It describes how people should complete tasks across MediCare's four roles.

## Interaction principles

1. **Make the next step clear.** Use outcome-based action labels such as “Confirm appointment” or “Save prescription.” Give each screen state one dominant action and confirm successful changes.
2. **Reduce choice overload.** Group related options, provide search and useful filters for long catalogs, and keep advanced controls secondary until needed.
3. **Reveal complexity progressively.** Ask for information when relevant, keep optional details secondary, and avoid asking users to repeat available profile data.
4. **Use familiar patterns.** Keep navigation, forms, calendars, dialogs, and status terminology consistent. Do not hide essential actions behind hover-only controls or unfamiliar gestures.
5. **Support recognition.** Show useful context beside choices: doctor specialty and fee, appointment date and time, medicine stock and expiry. Keep confirmation summaries concise.
6. **Make controls easy to use.** Aim for touch targets of at least 44×44 CSS pixels, with visible spacing. Ensure tasks work with keyboard and touch.
7. **Prevent errors and support recovery.** Validate near the field, preserve entered values after errors, explain how to recover, and confirm consequential actions. The server remains authoritative for business rules.
8. **Keep users oriented.** Show the active role and section, preserve context in multi-step tasks, and format dates, times, currency, and units clearly.
9. **Represent system state honestly.** Loading must not imply success. Empty states should suggest a next step. Report success only after API confirmation; explain failures and whether retry is safe.

## Flow review checklist

1. Can the user identify where they are and what to do next?
2. Is there one clear primary action for this state?
3. Are choices grouped and limited to what is useful now?
4. Can important details be reviewed before confirmation?
5. Are errors preventable and recoverable?
6. Does the flow avoid unnecessary repetition and preserve entered data?
7. Are loading, empty, failure, and success outcomes clear?
8. Can the task be completed by keyboard, touch, and on a narrow screen?
