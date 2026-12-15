# DeFormer project page

The project page of **DeFormer: Latent-Based Music Source Separation Beyond Four Stems**, served by
GitHub Pages from this branch. It is a static site with no build step.

| Path | Contents |
|---|---|
| `index.html` | Entry point. Tabs are hash routes: `#/`, `#/method`, `#/results`, `#/examples`. |
| `assets/data/content.js` | All copy and numbers. |
| `assets/data/examples.js` | The 45 listening examples. |
| `assets/site.js`, `assets/site.css` | Rendering, method animations, results charts, example player and styling. |
| `audio/` | Example audio (mp3, 320 kbps). |
| `media/` | Overview video and its poster. |

To preview it locally:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

The code, checkpoints and documentation are on the `main` branch.
