"""Install playwright and Chromium. Run python tests/scanner31.py OUTPUT [--baseline OLD_OUTPUT] [--url URL]."""
import argparse
import csv
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

def run(page, args, lang, series):
    name = lang + series + '.json'
    target = args.output / name
    page.goto(args.url.rstrip('/') + '/scanner-test.html' + ('?series=2' if series == 'additional' else ''))
    page.select_option('#lang', lang)
    if series == 'extended':
        page.check('#batch')
    page.click('#go')
    page.wait_for_selector('#go:visible', timeout=900000)
    print(name, page.inner_text('#state'), page.inner_text('#result'), flush=True)
    with page.expect_download() as download:
        page.click('#report')
    download.value.save_as(target)
    result = json.loads(target.read_text(encoding='utf-8'))
    assert (result['language'], result['series']) == (lang, series)
    assert result['notRun'] == 0 and len(result['rows']) == result['planned']
    old = None
    if args.baseline and args.baseline.suffix == '.csv':
        with args.baseline.open(encoding='utf-8') as fp:
            group = [r for r in csv.DictReader(fp) if r['lang'] == lang and r['series'] == series]
        old = dict(language=lang, series=series, protocol='v31-7', planned=len(group),
                   catalog=int(group[0]['catalog']), rows=[
            dict(view=r['view'], expected=r['expected'] or None, kind=r['kind'],
                 ids=r['ids'].split(), ms=int(r['ms']), unavailable=int(r['unavailable'])) for r in group])
    elif args.baseline:
        old = json.loads((args.baseline / name).read_text(encoding='utf-8'))
    summary = page.evaluate("""async ([r,old])=>{
      const m=await import('./scanner/metrics.js?v=310');
      return old ? m.compare(old,r) : {after:m.summarize(r),changes:[]};
    }""", [result, old])
    print(*summary['changes'], sep='\n')
    s = summary['after']
    return s['falseStrong'] == 0 and s['rejected'] == s['blanks'] and not any(
        'première place perdue' in change or 'à confirmer désormais' in change for change in summary['changes'])

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--baseline', type=Path)
    parser.add_argument('--url', default='https://seuitsei.github.io/tcg-portfolio/v3/')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=False)
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        outcomes = []
        for lang in ('fr', 'ja', 'en'):
            page = browser.new_page()
            for series in ('extended', 'additional'):
                outcomes.append(run(page, args, lang, series))
            page.close()
        browser.close()
    raise SystemExit(0 if all(outcomes) else 1)
