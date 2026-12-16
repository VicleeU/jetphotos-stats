#!/usr/bin/env osascript -l JavaScript
// Fill and submit a Greasy Fork version form from an already logged-in Safari.
//
// Safari must be logged in to Greasy Fork and "Allow JavaScript from Apple Events"
// must be enabled (Develop menu). No credentials are stored or requested.
//
// Usage:
//   osascript -l JavaScript tools/publish/greasyfork-safari.js -- <file.user.js> <scriptId> [changelog]
//
// The tab at https://greasyfork.org/zh-CN/scripts/<scriptId>/versions/new is reused
// when present, otherwise a new one is opened. Run this from Terminal: the shell
// that calls osascript needs Apple Events permission for Safari.

function run(argv) {
  var file = argv[0];
  var scriptId = argv[1];
  if (!file || !scriptId) {
    throw new Error('usage: greasyfork-safari.js -- <file.user.js> <scriptId> [changelog]');
  }

  ObjC.import('Foundation');
  var code = ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError(file, $.NSUTF8StringEncoding, null));
  if (!code) throw new Error('could not read ' + file);

  var target = 'https://greasyfork.org/zh-CN/scripts/' + scriptId + '/versions/new';
  var Safari = Application('Safari');
  Safari.activate();

  function pickDoc() {
    var docs = Safari.documents;
    for (var i = 0; i < docs.length; i++) {
      var u = '';
      try { u = String(docs[i].url()); } catch (e) { u = ''; }
      if (u.indexOf('/scripts/' + scriptId + '/versions/new') >= 0) return docs[i];
    }
    return null;
  }

  var doc = pickDoc();
  if (!doc) {
    // Open the form in a new window and wait for it to land on the form.
    doc = Safari.make({ new: 'document', withProperties: { URL: target } });
    var waited = 0;
    while (waited < 40) {
      delay(0.5);
      waited += 0.5;
      var d = pickDoc();
      if (d) { doc = d; break; }
    }
  }

  function js(c) {
    return Safari.doJavaScript(c, { in: doc });
  }

  var href = String(js('location.href'));
  if (href.indexOf('/scripts/' + scriptId + '/versions/new') < 0) {
    throw new Error('not on the version form (got ' + href + '); open ' + target + ' and log in first');
  }

  // Wait for the code textarea to be rendered.
  var ready = false;
  for (var t = 0; t < 40; t++) {
    var probe = js('var ta=document.getElementById("script_version_code"); ta?1:0');
    if (String(probe) === '1') { ready = true; break; }
    delay(0.5);
  }
  if (!ready) throw new Error('code field #script_version_code never appeared');

  js('document.getElementById("script_version_code").value="";');
  var chunk = 40000;
  for (var i = 0; i < code.length; i += chunk) {
    var part = code.slice(i, i + chunk);
    js('document.getElementById("script_version_code").value += ' + JSON.stringify(part) + ';');
  }

  var changelog = argv[2] || 'Release update';
  js('var cl=document.getElementById("script_version_changelog"); if(cl){cl.value=' + JSON.stringify(changelog) + ';}');

  var len = js('document.getElementById("script_version_code").value.length');
  if (String(len) !== String(code.length)) {
    throw new Error('textarea length mismatch: ' + len + ' vs ' + code.length);
  }

  js('document.getElementById("new_script_version").submit();');
  return 'submitted ' + code.length + ' characters to /scripts/' + scriptId;
}
