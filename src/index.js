import {
  REST,
  Routes,
  EmbedBuilder,
} from "discord.js";

const TMDB_ACCESS_TOKEN =
  process.env.TMDB_ACCESS_TOKEN;

const DISCORD_TOKEN =
  process.env.DISCORD_TOKEN;

const DISCORD_CHANNEL_ID =
  process.env.DISCORD_CHANNEL_ID;

const TOP_LIMIT =
  parseInt(
    process.env.TOP_LIMIT || "10",
    10,
  );

if (
  !TMDB_ACCESS_TOKEN ||
  !DISCORD_TOKEN ||
  !DISCORD_CHANNEL_ID
) {
  console.error(
    "Missing TMDB_ACCESS_TOKEN, DISCORD_TOKEN or DISCORD_CHANNEL_ID.",
  );

  process.exit(1);
}

const TMDB_BASE_URL =
  "https://api.themoviedb.org/3";

const TMDB_IMAGE_BASE =
  "https://image.tmdb.org/t/p/w500";

const rest =
  new REST({
    version: "10",
  }).setToken(
    DISCORD_TOKEN,
  );

/**
 * Basic TMDB request.
 */
async function tmdbFetch(path) {
  const response =
    await fetch(
      `${TMDB_BASE_URL}${path}`,
      {
        headers: {
          Authorization:
            `Bearer ${TMDB_ACCESS_TOKEN}`,

          accept:
            "application/json",
        },
      },
    );

  if (!response.ok) {
    throw new Error(
      `TMDB request failed: ${response.status}`,
    );
  }

  return response.json();
}

/**
 * Weekly trending movies + TV shows.
 */
async function getWeeklyTrending() {
  console.log(
    "📡 Loading weekly TMDB trends...",
  );

  const data =
    await tmdbFetch(
      "/trending/all/week?language=pt-BR",
    );

  const results =
    Array.isArray(
      data.results,
    )
      ? data.results
      : [];

  const media =
    results.filter(
      (item) =>
        item.media_type === "movie" ||
        item.media_type === "tv",
    );

  return media.slice(
    0,
    TOP_LIMIT,
  );
}

/**
 * Get IMDb ID.
 */
async function getExternalIds(item) {
  try {
    const data =
      await tmdbFetch(
        `/${item.media_type}/${item.id}/external_ids`,
      );

    return {
      imdbId:
        data.imdb_id || null,
    };
  } catch (error) {
    console.warn(
      `⚠️ External IDs unavailable for ${item.id}`,
    );

    return {
      imdbId: null,
    };
  }
}

/**
 * Find the best available poster.
 *
 * Sometimes trending results don't contain
 * poster_path, especially for TV shows.
 *
 * In that case, query the TMDB images endpoint.
 */
async function getBestPosterPath(item) {
  /**
   * Normal case.
   */
  if (item.poster_path) {
    return item.poster_path;
  }

  console.log(
    `🖼️ No poster in trending result for "${getTitle(item)}". Looking for fallback...`,
  );

  try {
    const data =
      await tmdbFetch(
        `/${item.media_type}/${item.id}/images` +
        "?include_image_language=pt-BR,pt,en,null",
      );

    const posters =
      Array.isArray(
        data.posters,
      )
        ? data.posters
        : [];

    if (posters.length > 0) {
      console.log(
        `✅ Fallback poster found for "${getTitle(item)}".`,
      );

      return (
        posters[0].file_path ||
        null
      );
    }
  } catch (error) {
    console.warn(
      `⚠️ Could not load fallback poster for "${getTitle(item)}".`,
    );
  }

  /**
   * Final fallback:
   * use backdrop if there really is no poster.
   */
  if (item.backdrop_path) {
    console.log(
      `ℹ️ Using backdrop fallback for "${getTitle(item)}".`,
    );

    return item.backdrop_path;
  }

  console.warn(
    `⚠️ No image available for "${getTitle(item)}".`,
  );

  return null;
}

/**
 * Portuguese display title.
 */
function getTitle(item) {
  if (
    item.media_type === "movie"
  ) {
    return (
      item.title ||
      item.original_title ||
      "Filme"
    );
  }

  return (
    item.name ||
    item.original_name ||
    "Série"
  );
}

/**
 * Original title.
 */
function getOriginalTitle(item) {
  if (
    item.media_type === "movie"
  ) {
    return (
      item.original_title ||
      ""
    );
  }

  return (
    item.original_name ||
    ""
  );
}

/**
 * Release year.
 */
function getYear(item) {
  const date =
    item.media_type === "movie"
      ? item.release_date
      : item.first_air_date;

  if (
    typeof date === "string" &&
    date.length >= 4
  ) {
    return date.slice(
      0,
      4,
    );
  }

  return "—";
}

/**
 * Movie / TV label.
 */
function getMediaLabel(item) {
  return (
    item.media_type === "movie"
      ? "🎬 Filme"
      : "📺 Série"
  );
}

/**
 * TMDB rating.
 */
function formatRating(
  voteAverage,
) {
  if (
    typeof voteAverage !== "number" ||
    voteAverage <= 0
  ) {
    return "Sem nota";
  }

  return (
    `⭐ ${voteAverage.toFixed(1)}/10`
  );
}

/**
 * Build one Discord embed.
 *
 * Synopsis/description intentionally removed.
 */
function buildEmbed(
  item,
  position,
  imdbId,
  posterPath,
) {
  const title =
    getTitle(item);

  const originalTitle =
    getOriginalTitle(item);

  const year =
    getYear(item);

  const mediaLabel =
    getMediaLabel(item);

  const tmdbUrl =
    item.media_type === "movie"
      ? `https://www.themoviedb.org/movie/${item.id}`
      : `https://www.themoviedb.org/tv/${item.id}`;

  const imdbUrl =
    imdbId
      ? `https://www.imdb.com/title/${imdbId}/`
      : null;

  const embed =
    new EmbedBuilder()
      .setColor(
        0x01b4e4,
      )

      /**
       * Fire emoji removed.
       */
      .setAuthor({
        name:
          `#${position} mais popular da semana`,
      })

      .setTitle(
        title,
      )

      .setURL(
        imdbUrl ||
          tmdbUrl,
      )

      .addFields(
        {
          name: "Tipo",
          value:
            mediaLabel,
          inline: true,
        },

        {
          name: "Ano",
          value:
            year,
          inline: true,
        },

        {
          name: "Nota",
          value:
            formatRating(
              item.vote_average,
            ),
          inline: true,
        },
      );

  /**
   * Original title only when different.
   */
  if (
    originalTitle &&
    originalTitle.toLowerCase() !==
      title.toLowerCase()
  ) {
    embed.addFields({
      name:
        "Título original",

      value:
        originalTitle,

      inline:
        false,
    });
  }

  /**
   * NO synopsis/description.
   */

  /**
   * Poster or fallback image.
   */
  if (posterPath) {
    embed.setThumbnail(
      `${TMDB_IMAGE_BASE}${posterPath}`,
    );
  }

  /**
   * Links.
   */
  const links = [];

  if (imdbUrl) {
    links.push(
      `[IMDb](${imdbUrl})`,
    );
  }

  links.push(
    `[TMDB](${tmdbUrl})`,
  );

  embed.addFields({
    name:
      "🔗 Ver detalhes",

    value:
      links.join(
        " • ",
      ),

    inline:
      false,
  });

  embed.setFooter({
    text:
      "Ranking semanal • Dados: TMDB",
  });

  return embed;
}

/**
 * Send weekly Top 10.
 */
async function sendWeeklyRanking(
  items,
) {
  const embeds = [];

  for (
    let i = 0;
    i < items.length;
    i++
  ) {
    const item =
      items[i];

    /**
     * IMDb ID and poster fallback
     * can be loaded at the same time.
     */
    const [
      external,
      posterPath,
    ] =
      await Promise.all([
        getExternalIds(
          item,
        ),

        getBestPosterPath(
          item,
        ),
      ]);

    const embed =
      buildEmbed(
        item,
        i + 1,
        external.imdbId,
        posterPath,
      );

    embeds.push(
      embed.toJSON(),
    );

    await new Promise(
      (resolve) =>
        setTimeout(
          resolve,
          100,
        ),
    );
  }

  await rest.post(
    Routes.channelMessages(
      DISCORD_CHANNEL_ID,
    ),

    {
      body: {
        content:
          "## 🍿 Top 10 filmes e séries da semana\nOs títulos mais populares da semana:",

        embeds,
      },
    },
  );

  console.log(
    `✅ Posted ${embeds.length} weekly titles to Discord.`,
  );
}

async function run() {
  console.log(
    "=".repeat(60),
  );

  console.log(
    "Weekly Movies & TV Discord Bot",
  );

  console.log(
    "=".repeat(60),
  );

  const trending =
    await getWeeklyTrending();

  console.log(
    `🎯 Selected ${trending.length} titles.`,
  );

  trending.forEach(
    (
      item,
      index,
    ) => {
      console.log(
        `${index + 1}. ` +
          `${getTitle(item)} ` +
          `[${item.media_type}]`,
      );
    },
  );

  if (
    trending.length === 0
  ) {
    console.log(
      "No trending titles found.",
    );

    return;
  }

  await sendWeeklyRanking(
    trending,
  );
}

run()
  .then(() => {
    console.log(
      "\n✅ Bot finished successfully.",
    );

    process.exit(0);
  })
  .catch((error) => {
    console.error(
      "\n❌ Fatal error:",
      error,
    );

    process.exit(1);
  });
