// Keep the original local Playwright recording. Derive short, overlapping review clips.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

export function checkVideoTools() {
  for (const tool of ['ffmpeg','ffprobe']) {
    execFileSync(tool,['-version'],{windowsHide:true,stdio:'ignore'});
  }
}

function duration(file, cwd) {
  const output = execFileSync('ffprobe', [
    '-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',file,
  ], {cwd,encoding:'utf8',windowsHide:true});
  const seconds = Number(output.trim());
  assert(Number.isFinite(seconds) && seconds>0, 'Video has no playable duration');
  return seconds;
}

export function reviewClips({dir,result}) {
  assert.equal(result.videos?.length,1);
  const source = result.videos[0];
  assert(/^(?:page@)?[a-z0-9-]+\.webm$/i.test(source));
  const length = duration(source,dir);
  const clips = [];
  function clip(name,startMs,endMs) {
    // Use a 2 s overlap; scenario timestamps and the Chromium video clock have different origins.
    const start = Math.max(0,(startMs-result.timings.videoStart)/1000 - 2);
    const end = Math.min(length,(endMs-result.timings.videoStart)/1000 + 2);
    assert(end>start,'Review clip lies outside the recording');
    const file = name+'.mp4';
    execFileSync('ffmpeg', [
      '-nostdin','-loglevel','error','-n','-ss',String(start),'-i',source,'-t',String(end-start),
      '-map','0:v','-an','-c:v','libx264','-threads','2','-preset','veryfast','-crf','19',
      '-pix_fmt','yuv420p','-movflags','+faststart',file,
    ], {cwd:dir,windowsHide:true});
    const actual = duration(file,dir);
    assert(Math.abs(actual - (end - start)) < 0.5, 'Incomplete review clip');
    clips.push({file,start,end,duration:actual});
  }
  const retry = result.attempts?.find(x=>x.verified && x.outcome==='DEFEAT' && x.retry);
  if (retry) clip('defeat-and-restart',retry.ended-6500,retry.retry.at+3500);
  const win = result.attempts?.find(x=>x.verified && x.town && x.outcome==='VICTORY');
  if (win) {
    for (const [first,last] of [[1,4],[5,8],[9,12],[13,14]]) {
      const start = first===1 ? win.at-4500 : win.stages[first-1].start;
      const end = last===14 ? result.elapsed : win.stages[last-1].end;
      clip('stages-'+first+'-'+last,start,end);
    }
  }
  const review = result.attempts?.find(x=>x.investigate);
  if (review) {
    const battle = review.battles.at(-1);
    clip('battle-review',battle.at-3000,result.elapsed);
  }
  const attempts = (result.attempts ?? []).map((x,i)=>({
    number:i+1, outcome:x.verified ? x.outcome : x.investigate ? 'REVIEW_REQUIRED' : 'UNVERIFIED', badges:x.badges,
    fromSeconds:(x.at-result.timings.videoStart)/1000,
    toSeconds:x.ended !== undefined ? (x.ended-result.timings.videoStart)/1000 : length,
  }));
  const index = {build:result.build.id,source,duration:length,scenarioOffset:result.timings.videoStart,attempts,clips};
  fs.writeFileSync(path.join(dir,'clips.json'),JSON.stringify(index,null,2)+'\n',{flag:'wx'});
}
