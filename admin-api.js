/* GitHub Contents API client for the admin editor.
   The token is supplied by the page; this file never stores one. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.AdminApi = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const OWNER = "zachwich";
  const REPO = "pa_interview_questions";
  const SECTIONS_PATH = "sections.json";
  const BRANCH = "main";
  const API_ROOT = "https://api.github.com";

  function fail(message, code) {
    const err = new Error(message);
    err.code = code;
    return err;
  }

  function normalizeQuestionText(str) {
    return String(str || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function cleanQuestion(item) {
    if (!item || typeof item !== "object") return null;
    if (typeof item.q !== "string" || !item.q.trim()) return null;
    const cat = String(item.cat == null ? "" : item.cat).trim() || "Behavioral";
    return {
      cat: cat,
      q: String(item.q).trim(),
      tip: item.tip == null ? "" : String(item.tip)
    };
  }

  function cleanBank(questions) {
    if (!Array.isArray(questions)) throw fail("The question bank must be a list.", "badfile");
    return questions.map(function (item, i) {
      const cleaned = cleanQuestion(item);
      if (!cleaned) {
        throw fail("Question " + (i + 1) + " is missing text.", "badfile");
      }
      return cleaned;
    });
  }

  function parseBankJson(text, label) {
    const name = label || "question file";
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      throw fail(name + " on GitHub is not valid JSON.", "badfile");
    }
    if (!Array.isArray(parsed)) {
      throw fail(name + " must be a JSON array of {cat, q, tip} objects.", "badfile");
    }
    return parsed.map(function (item, i) {
      const cleaned = cleanQuestion(item);
      if (!cleaned) {
        throw fail(name + " item " + (i + 1) + " is missing question text.", "badfile");
      }
      return cleaned;
    });
  }

  function serializeBank(questions) {
    return JSON.stringify(cleanBank(questions), null, 2) + "\n";
  }

  function safePath(filePath) {
    const clean = String(filePath || "").replace(/^\/+/, "");
    const parts = clean.split("/");
    if (!clean || !/^[A-Za-z0-9._/-]+$/.test(clean) || parts.some(function (part) {
      return !part || part === "." || part === "..";
    })) {
      throw fail("That file path is not allowed.", "badfile");
    }
    return clean;
  }

  function encodeRepoPath(clean) {
    return clean.split("/").map(function (part) { return encodeURIComponent(part); }).join("/");
  }

  function isSectionId(id) {
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
  }

  function cleanSection(item, index) {
    const n = (index == null ? 0 : index) + 1;
    if (!item || typeof item !== "object") throw fail("Section " + n + " is invalid.", "badfile");
    const id = String(item.id || "").trim();
    if (!isSectionId(id)) {
      throw fail("Section id \"" + id + "\" must use lowercase letters, numbers, and hyphens.", "badfile");
    }
    const title = String(item.title || "").trim();
    if (!title) throw fail("Section \"" + id + "\" needs a title.", "badfile");
    const description = item.description == null ? "" : String(item.description).trim();
    const file = safePath(item.file || ("questions/" + id + ".json"));
    if (file.indexOf("questions/") !== 0 || file.slice(-5) !== ".json") {
      throw fail("Section files must live in questions/ and end with .json.", "badfile");
    }
    return { id: id, title: title, description: description, file: file };
  }

  function parseSections(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      throw fail("sections.json on GitHub is not valid JSON.", "badfile");
    }
    if (!Array.isArray(parsed)) throw fail("sections.json must be a JSON array.", "badfile");
    const sections = parsed.map(cleanSection);
    const ids = {};
    sections.forEach(function (section) {
      if (ids[section.id]) throw fail("sections.json lists \"" + section.id + "\" more than once.", "badfile");
      ids[section.id] = true;
    });
    return sections;
  }

  function serializeSections(sections) {
    return JSON.stringify(sections.map(cleanSection), null, 2) + "\n";
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    const binary = atob(String(b64).replace(/\s/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function header(res, name) {
    if (!res || !res.headers || typeof res.headers.get !== "function") return "";
    return res.headers.get(name) || "";
  }

  function githubFailureMessage(status, data, res, what) {
    const apiMsg = data && data.message ? String(data.message) : "";
    const needed = header(res, "x-accepted-github-permissions");
    const neededNote = needed ? " GitHub asked for permission: " + needed + "." : "";
    if (status === 401) {
      return "GitHub rejected this token. It may be invalid, expired, or revoked. Create a new fine-grained token and paste it again.";
    }
    if (status === 403 && /rate limit/i.test(apiMsg)) {
      return "GitHub rate limit reached for this token. Wait a few minutes and try again.";
    }
    if (status === 403) {
      return "This token cannot " + what + ". Create a fine-grained token for zachwich/pa_interview_questions with repository permission Contents set to Read and write." +
        neededNote + (apiMsg ? " GitHub said: " + apiMsg : "");
    }
    if (status === 404) {
      return "GitHub could not find " + what + " with this token. On the fine-grained token, set repository access to Only select repositories → pa_interview_questions, and Contents to Read and write." +
        (apiMsg ? " GitHub said: " + apiMsg : "");
    }
    return "GitHub request failed (" + status + ") while trying to " + what + "." +
      (apiMsg ? " GitHub said: " + apiMsg : "");
  }

  function normalizeToken(token) {
    let value = String(token || "").trim().replace(/^Bearer\s+/i, "").trim();
    if (!value) throw fail("Paste a GitHub personal access token to sign in.", "auth");
    if (/\s/.test(value)) {
      throw fail("That doesn’t look like a single token. Paste the token only, with no extra words or line breaks.", "auth");
    }
    return value;
  }

  async function gh(token, path, options) {
    const method = (options && options.method) || "GET";
    const headers = {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28"
    };
    if (options && options.body) headers["Content-Type"] = "application/json";
    let res;
    try {
      res = await fetch(API_ROOT + path, {
        method: method,
        headers: headers,
        body: options && options.body ? JSON.stringify(options.body) : undefined
      });
    } catch (e) {
      throw fail("Couldn’t reach GitHub. Check your connection and try again.", "network");
    }
    const text = await res.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); }
      catch (e) { data = { message: text.slice(0, 300) }; }
    }
    return { ok: res.ok, status: res.status, data: data, headers: res.headers };
  }

  async function loadRawFile(token, filePath) {
    const authToken = normalizeToken(token);
    const clean = safePath(filePath);
    const result = await gh(authToken, "/repos/" + OWNER + "/" + REPO + "/contents/" + encodeRepoPath(clean) + "?ref=" + encodeURIComponent(BRANCH));
    if (result.status === 404) {
      const slash = clean.lastIndexOf("/");
      const parent = slash === -1 ? "" : clean.slice(0, slash);
      const baseName = slash === -1 ? clean : clean.slice(slash + 1);
      const listPath = "/repos/" + OWNER + "/" + REPO + "/contents" +
        (parent ? "/" + encodeRepoPath(parent) : "") + "?ref=" + encodeURIComponent(BRANCH);
      const listing = await gh(authToken, listPath);
      if (listing.status === 404 && parent) {
        return { text: "", sha: null, missing: true, path: clean };
      }
      if (!listing.ok) {
        const code = listing.status === 401 ? "auth" : (listing.status === 403 ? "forbidden" : "notfound");
        throw fail(githubFailureMessage(listing.status, listing.data, listing, "list " + (parent || "the repository")), code);
      }
      const names = Array.isArray(listing.data) ? listing.data.map(function (entry) { return entry && entry.name; }) : [];
      if (names.indexOf(baseName) !== -1) {
        throw fail(
          "GitHub could not read " + clean + " with this token, even though the file is in the repository. Set repository permission Contents to Read and write on pa_interview_questions.",
          "forbidden"
        );
      }
      return { text: "", sha: null, missing: true, path: clean };
    }
    if (!result.ok) {
      const code = result.status === 401 ? "auth" : (result.status === 403 ? "forbidden" : "github");
      throw fail(githubFailureMessage(result.status, result.data, result, "read " + clean), code);
    }
    if (!result.data || result.data.content == null) {
      throw fail("GitHub did not return the contents of " + clean + ".", "badfile");
    }
    return { text: base64ToUtf8(result.data.content), sha: result.data.sha || null, missing: false, path: clean };
  }

  async function loadBank(token, filePath) {
    const raw = await loadRawFile(token, filePath);
    if (raw.missing) return { questions: [], sha: null, missing: true, path: raw.path };
    return {
      questions: parseBankJson(raw.text, raw.path),
      sha: raw.sha,
      missing: false,
      path: raw.path
    };
  }

  async function loadSections(token) {
    const raw = await loadRawFile(token, SECTIONS_PATH);
    if (raw.missing) return { sections: [], sha: null, missing: true };
    return { sections: parseSections(raw.text), sha: raw.sha, missing: false };
  }

  async function verifyAccess(token) {
    const authToken = normalizeToken(token);
    const userRes = await gh(authToken, "/user");
    if (!userRes.ok) {
      const code = userRes.status === 401 ? "auth" : (userRes.status === 403 ? "forbidden" : "github");
      throw fail(githubFailureMessage(userRes.status, userRes.data, userRes, "verify this token"), code);
    }
    const login = userRes.data && userRes.data.login ? String(userRes.data.login) : "";
    if (!login) throw fail("GitHub did not return an account name for this token.", "github");

    const repoRes = await gh(authToken, "/repos/" + OWNER + "/" + REPO);
    if (!repoRes.ok) {
      const code = repoRes.status === 401 ? "auth" : (repoRes.status === 404 ? "notfound" : (repoRes.status === 403 ? "forbidden" : "github"));
      throw fail(githubFailureMessage(repoRes.status, repoRes.data, repoRes, OWNER + "/" + REPO), code);
    }
    const perms = (repoRes.data && repoRes.data.permissions) || {};
    if (!perms.push) {
      throw fail(
        "Signed in as @" + login + ", but this token does not have push access to " + OWNER + "/" + REPO +
        ". Editing is limited to an account that can push to that repository. If this is your account, the token is under-scoped: set repository permission Contents to Read and write.",
        "nopush"
      );
    }
    return { login: login };
  }

  async function verifyAndLoad(token) {
    const access = await verifyAccess(token);
    const manifest = await loadSections(token);
    return {
      login: access.login,
      sections: manifest.sections,
      sha: manifest.sha,
      missing: manifest.missing
    };
  }

  function isPublishConflict(status, data) {
    if (status === 409) return true;
    const msg = data && data.message ? String(data.message) : "";
    return status === 422 && /sha|already exists/i.test(msg);
  }

  async function publishContent(token, filePath, text, sha, message) {
    const authToken = normalizeToken(token);
    const clean = safePath(filePath);
    const body = {
      message: message || ("Update " + clean),
      content: utf8ToBase64(text),
      branch: BRANCH
    };
    if (sha) body.sha = sha;
    const result = await gh(authToken, "/repos/" + OWNER + "/" + REPO + "/contents/" + encodeRepoPath(clean), {
      method: "PUT",
      body: body
    });
    if (isPublishConflict(result.status, result.data)) {
      throw fail(clean + " changed on GitHub since you loaded it, so this publish was not applied.", "conflict");
    }
    if (!result.ok) {
      const code = result.status === 401 ? "auth" : (result.status === 403 ? "forbidden" : "github");
      throw fail(githubFailureMessage(result.status, result.data, result, "publish " + clean), code);
    }
    const newSha = result.data && result.data.content && result.data.content.sha;
    const commitSha = result.data && result.data.commit && result.data.commit.sha;
    return { sha: newSha || sha || null, commitSha: commitSha || null, path: clean };
  }

  async function publishBank(token, filePath, questions, sha) {
    const clean = safePath(filePath);
    const cleaned = cleanBank(questions);
    return publishContent(
      token,
      clean,
      JSON.stringify(cleaned, null, 2) + "\n",
      sha,
      "Update " + clean + " from admin (" + cleaned.length + ")"
    );
  }

  async function publishSections(token, sections, sha) {
    return publishContent(token, SECTIONS_PATH, serializeSections(sections), sha, "Update interview sections");
  }

  async function createSection(token, draft, sections, sectionsSha) {
    const id = String(draft && draft.id || "").trim();
    const title = String(draft && draft.title || "").trim();
    const description = String(draft && draft.description || "").trim();
    if (!isSectionId(id)) {
      throw fail("Use a short id like it-technical: lowercase letters, numbers, and hyphens.", "badfile");
    }
    if (!title) throw fail("A new section needs a title.", "badfile");
    const current = (sections || []).map(cleanSection);
    if (current.some(function (section) { return section.id === id; })) {
      throw fail("A section with id \"" + id + "\" already exists.", "badfile");
    }
    const file = "questions/" + id + ".json";
    if (current.some(function (section) { return section.file === file; })) {
      throw fail("That question file is already used by another section.", "badfile");
    }
    await publishContent(token, file, "[]\n", null, "Add empty question bank " + file);
    const next = current.concat([{ id: id, title: title, description: description, file: file }]);
    try {
      const published = await publishSections(token, next, sectionsSha);
      return { sections: next, sha: published.sha, file: file, id: id };
    } catch (err) {
      if (err.code === "conflict") {
        err.message = "Created " + file + ", but sections.json changed before it could be updated. Reload and add the section again if it is missing.";
      }
      throw err;
    }
  }

  return {
    OWNER: OWNER,
    REPO: REPO,
    SECTIONS_PATH: SECTIONS_PATH,
    BRANCH: BRANCH,
    normalizeQuestionText: normalizeQuestionText,
    cleanQuestion: cleanQuestion,
    cleanBank: cleanBank,
    parseBankJson: parseBankJson,
    serializeBank: serializeBank,
    safePath: safePath,
    isSectionId: isSectionId,
    cleanSection: cleanSection,
    parseSections: parseSections,
    serializeSections: serializeSections,
    utf8ToBase64: utf8ToBase64,
    base64ToUtf8: base64ToUtf8,
    githubFailureMessage: githubFailureMessage,
    normalizeToken: normalizeToken,
    loadRawFile: loadRawFile,
    loadBank: loadBank,
    loadSections: loadSections,
    verifyAccess: verifyAccess,
    verifyAndLoad: verifyAndLoad,
    publishContent: publishContent,
    publishBank: publishBank,
    publishSections: publishSections,
    createSection: createSection,
    isPublishConflict: isPublishConflict
  };
});
