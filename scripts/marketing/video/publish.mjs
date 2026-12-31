// Posts a finished video to Instagram, TikTok and YouTube through Buffer, and reads how
// earlier ones did. One key, no app review with each platform (docs/marketing/VIDEO.md).
import { readFileSync } from "node:fs";

const API = "https://api.buffer.com";
const UPLOADS = "https://uploads.buffer.com/uploads";
const SERVICES = ["instagram", "tiktok", "youtube"];
/** YouTube category "Howto & Style". */
const CATEGORY = "26";
const base64 = (s) => Buffer.from(s).toString("base64");

export function createBuffer(key, { fetcher = fetch } = {}) {
  const auth = { authorization: `Bearer ${key}` };

  async function ask(query, variables = {}) {
    const response = await fetcher(API, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ query, variables }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || body?.errors?.length)
      throw new Error(
        `Buffer ${response.status}: ${body?.errors?.[0]?.message ?? "no answer"}`,
      );
    return body.data;
  }

  /** The organization and its connected video channels, at most one per platform. */
  async function channels() {
    const { account } = await ask("{ account { organizations { id } } }");
    const organizationId = account.organizations[0]?.id;
    if (!organizationId) throw new Error("Buffer: no organization");
    const { channels: all } = await ask(
      "query($input: ChannelsInput!) { channels(input: $input) { id service isQueuePaused } }",
      { input: { organizationId } },
    );
    const used = SERVICES.flatMap((service) => {
      const found = all.filter((c) => c.service === service);
      if (found.length > 1)
        throw new Error(`Buffer: ${found.length} ${service} channels`);
      return found.filter((c) => !c.isQueuePaused);
    });
    return { organizationId, channels: used };
  }

  async function upload(file, organizationId) {
    const bytes = readFileSync(file);
    const response = await fetcher(UPLOADS, {
      method: "POST",
      headers: {
        ...auth,
        "tus-resumable": "1.0.0",
        "content-type": "application/offset+octet-stream",
        "upload-length": String(bytes.length),
        "upload-metadata": `filename ${base64("video.mp4")},organizationId ${base64(organizationId)}`,
      },
      body: bytes,
    });
    const asset = await response.json().catch(() => null);
    const id = asset?.id;
    if (!response.ok || !id)
      throw new Error(`Buffer upload failed (${response.status})`);
    return id;
  }

  return {
    /** Posts to every connected channel. One failing platform doesn't stop the others. */
    async post({ file, title, caption, coverMs, dueAt, draft }) {
      const { organizationId, channels: targets } = await channels();
      if (targets.length === 0) throw new Error("Buffer: no channel connected");
      const asset = await upload(file, organizationId);
      const results = [];
      for (const { id, service } of targets) {
        // The voice is synthetic and the video advertises our own app: say both.
        const metadata = {
          instagram: {
            type: "reel",
            shouldShareToFeed: true,
            isAiGenerated: true,
          },
          tiktok: { isAiGenerated: true, isBrandOrganic: true },
          youtube: {
            title,
            categoryId: CATEGORY,
            type: "short",
            privacy: "public",
            madeForKids: false,
            isAiGenerated: true,
          },
        }[service];
        try {
          const { createPost } = await ask(
            "mutation($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { id } } ... on MutationError { message } } }",
            {
              input: {
                channelId: id,
                text: caption,
                schedulingType: "automatic",
                mode: "customScheduled",
                dueAt,
                saveToDraft: draft,
                aiAssisted: true,
                assets: [
                  {
                    video: {
                      id: asset,
                      ...(service === "youtube"
                        ? {}
                        : { metadata: { thumbnailOffset: coverMs } }),
                    },
                  },
                ],
                metadata: { [service]: metadata },
              },
            },
          );
          results.push({
            service,
            ok: Boolean(createPost.post),
            detail: createPost.post?.id ?? createPost.message,
          });
        } catch (error) {
          results.push({ service, ok: false, detail: error.message });
        }
      }
      return results;
    },

    /** First line and numbers of the last posts. Research input, so failing is fine. */
    async results() {
      try {
        const { organizationId, channels: targets } = await channels();
        const { posts } = await ask(
          "query($input: PostsInput!) { posts(first: 40, input: $input) { edges { node { text channelId metrics { name value } } } } }",
          {
            input: {
              organizationId,
              filter: {
                status: ["sent"],
                channelIds: targets.map((c) => c.id),
              },
            },
          },
        );
        return posts.edges.map(({ node }) => ({
          platform: targets.find((c) => c.id === node.channelId)?.service,
          caption: node.text.slice(0, 120),
          numbers: Object.fromEntries(
            (node.metrics ?? []).map((m) => [m.name, m.value]),
          ),
        }));
      } catch (error) {
        console.warn(`No numbers from Buffer: ${error.message}`);
        return [];
      }
    },
  };
}
