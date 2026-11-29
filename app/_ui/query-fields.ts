// Which fields of a filter form take the address's values (issue 939, UX review). A slow answer must not
// erase what someone picked after they sent the form.

type Fields = Readonly<Record<string, string>>;

/**
 * `now`: the fields as they are; `wanted`: the address's values; `sent`: what the form sent for this address,
 * so only fields that are still the same take the answer. Without it (Back, a quick range, a swap), all do.
 */
export function fieldsToSet(now: Fields, wanted: Fields, sent: Fields | undefined): Fields {
  return Object.fromEntries(
    Object.entries(wanted).filter(([name]) => !sent || now[name] === sent[name]),
  );
}
