import express from 'express'
// Only serve the same static files that GitHub Pages publishes.
const site = express()
site.use(express.static('docs'))
site.listen(5173, '0.0.0.0')
