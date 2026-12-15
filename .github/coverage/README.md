# Mosslight authored coverage

With Node 24 and the checked-in lockfile:

```sh
npm ci --ignore-scripts --no-audit --no-fund --prefix .github/coverage
npm --prefix .github/coverage run coverage
```

Mosslight measures 152/152 lines and 321/327 branches (98.16%) across the authored editor, model, drawing engine, starter study and preview server. Editor integration tests exercise application handlers using DOM/Canvas/image doubles. The preview requests are real loopback HTTP. This report does not verify actual browser rendering or real input hardware.

The six unhit alternatives are documented without removing them from the denominator:

- The optional notification in `changed()` has no caller without a message.
- Add at eight layers, delete at one and move outside the list return defensively behind disabled UI controls; the tests assert the disabled limits without bypassing them.
- The image selection handler rechecks capacity in case a selection arrives after the layer limit has been reached; the normal picker already guards the limit.
- The preview server's secondary root check defends against paths escaping the root after the rejection of dot-prefixed path segments and backslashes.
