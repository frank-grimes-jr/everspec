// Only disposable browser tests use this helper. Never capture a user's validation session.
import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser } from '../tools/console/validate.mjs';

export async function withBrowser(name, journey, directory=process.env.EVERSPEC_TEST_SHOTS) {
  let browser, lastFrame;
  // The validation runner owns its context and closes it before the assertion.
  // Hold its last frame in memory and write it only if the test fails.
  const remember=async page=>{
    if (directory && page) lastFrame=await page.screenshot({timeout:3000}).catch(()=>undefined);
  };
  try {
    browser=await launchBrowser();
    await journey(browser,remember);
  } catch (error) {
    if (directory) {
      try {
        fs.mkdirSync(directory,{recursive:true});
        const base=path.join(directory,name+'-failure');
        fs.writeFileSync(base+'.txt',String(error.stack || error));
        if (lastFrame) fs.writeFileSync(base+'.png',lastFrame);
        const pages=browser?.contexts().flatMap(context=>context.pages()) || [];
        await Promise.allSettled(pages.map((page,i)=>page.screenshot({
          path:base+'-'+(i+1)+'.png',timeout:4000,animations:'disabled'
        })));
      } catch (captureError) { console.warn('Could not save browser diagnostics',captureError.message); }
    }
    throw error;
  } finally { await browser?.close().catch(()=>{}); }
}
