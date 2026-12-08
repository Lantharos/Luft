# luft-organization

Joins and leaves an organization for Setup, Settings and `luft org` over `com.lantharos.Organization1`, joins the organization an image was built for at its first start, and fetches the organization's newest policy every few hours and when the network connects. How it works is in [How policy is enforced](https://docs.luft.computer/inside/organizations/policy/#joining-an-organization).

`vm/run.sh` checks joining from a USB stick, fetching newer policy from a web server, refusing changed and unsigned files and leaving with a release file in a VM with SELinux enforcing.
