"use strict";

(() => {
  const normalize = (value) => String(value || "").normalize("NFKC").toLocaleLowerCase("ko-KR")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "");

  function sequenceMatch(text, query) {
    let fromIndex = 0;
    for (const character of query) {
      const index = text.indexOf(character, fromIndex);
      if (index === -1) return false;
      fromIndex = index + character.length;
    }
    return true;
  }

  window.SNU_PROFESSOR_SEARCH = Object.freeze({ normalize, sequenceMatch });
})();
