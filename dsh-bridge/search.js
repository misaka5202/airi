/**
 * Keyless web search for AIRI.
 *
 * The stage app asks for search results and has no key to give, so the bridge
 * reads a search engine's HTML result page and reduces it to the shape a search
 * tool wants: title, url, and one line of text.
 */

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

/** Strip tags, entities, and runs of whitespace from one HTML fragment. */
function textOf(html) {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&ensp;/g, ' ')
    .replace(/&#0183;/g, '·')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Read the href attribute of the first anchor inside a result block. */
function hrefOf(html) {
  const match = /href="([^"]+)"/.exec(html)
  return match ? match[1] : ''
}

export function createSearch({ fetchImpl = globalThis.fetch, log = () => {} } = {}) {
  async function fetchPage(url) {
    const response = await fetchImpl(url, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'Accept': 'text/html,application/xhtml+xml',
      },
      redirect: 'follow',
    })
    if (!response.ok)
      throw Object.assign(new Error(`search engine answered ${response.status}`), { status: 502 })
    return await response.text()
  }

  /** Bing wraps every result in `li.b_algo`; the anchor and the snippet live inside it. */
  function parseBing(html) {
    const results = []
    const blocks = html.split('<li class="b_algo"').slice(1)
    for (const block of blocks) {
      const titleMatch = /<h2[^>]*>([\s\S]*?)<\/h2>/.exec(block)
      if (!titleMatch)
        continue
      const url = hrefOf(titleMatch[1])
      const title = textOf(titleMatch[1])
      const snippetMatch = /<p[^>]*>([\s\S]*?)<\/p>/.exec(block)
      if (!url || !title)
        continue
      results.push({ title, url, content: snippetMatch ? textOf(snippetMatch[1]) : '' })
    }
    return results
  }

  /** DuckDuckGo's plain page is the fallback when Bing changes its markup. */
  function parseDuckDuckGo(html) {
    const results = []
    const blocks = html.split('result__body').slice(1)
    for (const block of blocks) {
      const linkMatch = /<a[^>]+class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block)
      if (!linkMatch)
        continue
      const snippetMatch = /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/.exec(block)
      results.push({
        title: textOf(linkMatch[2]),
        url: linkMatch[1],
        content: snippetMatch ? textOf(snippetMatch[1]) : '',
      })
    }
    return results
  }

  async function search(query, { count = 8 } = {}) {
    const text = String(query ?? '').trim()
    if (!text)
      return { ok: true, query: text, results: [] }

    const encoded = encodeURIComponent(text)
    const engines = [
      { name: 'bing', url: `https://www.bing.com/search?q=${encoded}&count=${count}&setlang=zh-hans`, parse: parseBing },
      { name: 'duckduckgo', url: `https://html.duckduckgo.com/html/?q=${encoded}`, parse: parseDuckDuckGo },
    ]

    for (const engine of engines) {
      try {
        const html = await fetchPage(engine.url)
        const results = engine.parse(html).slice(0, count)
        if (results.length > 0)
          return { ok: true, query: text, engine: engine.name, results }
      }
      catch (error) {
        log(`${engine.name}: ${error?.message ?? error}`)
      }
    }

    return { ok: false, query: text, results: [], error: 'every search engine returned no result' }
  }

  return { search }
}
