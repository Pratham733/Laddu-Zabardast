# PIN code data

`pin-states.json` contains distinct PIN and state pairs from the Department of Posts All India Pincode Directory, using the [May 2024 CSV mirror](https://github.com/dropdevrahul/pincodes-india) of the [Government of India dataset](https://data.gov.in/resource/all-india-pincode-directory-till-last-month). The source CSV had SHA-256 `84af12fa29adddedfa9addcf46546000d89d2e2899b2993dc88050fafc8861e2`. The source is published under the [Government Open Data License – India](https://data.gov.in/government-open-data-license-india).

The lookup excludes the test office at 999999. Each value lists the GST state codes reported for the PIN, separated by spaces. To refresh it, take the distinct six-digit `Pincode` and `StateName` pairs from the latest directory, omit test offices, and map state names to the codes in `../invoicetax/states.go`. Preserve all listed states for a shared PIN.
