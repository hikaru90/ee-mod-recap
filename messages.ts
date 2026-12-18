import { defineMessages } from 'eigen-sdk/official'

/**
 * The recap's own strings (plan/phase-module-repos.md, i18n): every language the app speaks.
 * Moved out of the core catalog (messages/*.json), where nothing else used them.
 */
export const recapMessages = defineMessages('recap', {
  en: {
    recap_push_title: 'Your daily recap',
    recap_err_no_person: 'The daily recap belongs to a person; this call runs as no person.',
    recap_err_not_member: 'No member {id}: the daily recap is for members of the company.',
    recap_err_admin_zone: 'Only the owner or an admin sets the company time zone for the recap.',
    recap_err_zone_empty: 'A time zone is an IANA name like Europe/Berlin; got an empty one.',
    recap_err_zone_unknown: 'Unknown time zone {zone}: use an IANA name like Europe/Berlin.',
  },
  de: {
    recap_push_title: 'Dein Tagesrückblick',
    recap_err_no_person: 'Der Tagesrückblick gehört einer Person; dieser Aufruf läuft ohne Person.',
    recap_err_not_member: 'Kein Mitglied {id}: Der Tagesrückblick ist für Mitglieder der Firma.',
    recap_err_admin_zone: 'Nur die Inhaberin, der Inhaber oder ein Admin legt die Firmen-Zeitzone für den Rückblick fest.',
    recap_err_zone_empty: 'Eine Zeitzone ist ein IANA-Name wie Europe/Berlin; angegeben war keine.',
    recap_err_zone_unknown: 'Unbekannte Zeitzone {zone}: Nimm einen IANA-Namen wie Europe/Berlin.',
  },
})
