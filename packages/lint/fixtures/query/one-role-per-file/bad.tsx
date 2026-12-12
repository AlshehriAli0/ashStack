import { queryOptions, useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

const fetchPosts = (signal?: AbortSignal) => api.get("/posts", { signal });

export const postQueries = {
  all: () => ["posts"] as const,
  list: () => queryOptions({ queryKey: [...postQueries.all(), "list"], queryFn: ({ signal }) => fetchPosts(signal) }),
};

export const usePosts = () => useQuery(postQueries.list());
