# Chord Finder

Find jazz and funk chord progressions and read them as a lead sheet. Everything runs in the browser.

```sh
npm install
npm run dev     # http://localhost:3000
npm run check   # lint, types, tests and static build
```

## Deploy to GitHub Pages

1. In the repository settings, open Pages and set the source to "GitHub Actions". This is needed once.
2. Push to `main`. The workflow `.github/workflows/deploy.yml` runs all checks, builds with `BASE_PATH=/chords` and deploys to https://fleidloff.github.io/chords/. You can also start it by hand in the Actions tab.

If the repository gets another name, change `/chords` in the workflow. Leave `BASE_PATH` out for a site at the root of a domain.

## Licenses

The fonts in `src/app/fonts` use the SIL Open Font License, see `public/font-licenses.txt`. VexFlow uses the MIT license.
