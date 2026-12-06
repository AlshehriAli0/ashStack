const TOKEN_RE = /[a-z]+/g;

export const hasToken = (input: string) => {
  TOKEN_RE.lastIndex = 0;
  return TOKEN_RE.test(input);
};
