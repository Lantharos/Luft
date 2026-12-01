## Why a file from an organization, or its code, can't be used

luft-organization-unsigned = This file isn’t signed by an organization.
luft-organization-tampered = This file was changed after its organization signed it.
# $problem is the reader's own description, such as a line number
luft-organization-unreadable = This file can’t be read: { $problem }
luft-organization-not-enrollment = This isn’t an organization’s file for joining it.
luft-organization-not-release = This isn’t a file for leaving an organization.
# $problems lists each mistake, separated by semicolons
luft-organization-policy-mistakes = The organization’s policy has mistakes: { $problems }
luft-organization-unnamed = The organization’s policy doesn’t say its name.
luft-organization-address = The organization’s address has to start with https://, not { $address }.
luft-organization-other-organization = This computer already belongs to { $name }.
luft-organization-other-key = This file wasn’t signed by { $name }.
luft-organization-older = This computer already has a newer policy from its organization.
luft-organization-not-member = This computer doesn’t belong to an organization.
luft-organization-other-computer = This file lets another computer leave, not this one.
luft-organization-code = That code doesn’t look right. It looks like acme.example or acme.example/k7q4m2.
# $problem says what went wrong, such as a timeout
luft-organization-unreachable = The organization couldn’t be reached: { $problem }
