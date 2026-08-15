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
async function tmdbFetch(
  path,
) {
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
 * Return weekly trending movies + TV shows.
 *
 * /trending/all/week also includes people,
 * so we explicitly remove them.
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
        item.media_type ===
          "movie" ||
        item.media_type ===
          "tv",
    );

  return media.slice(
    0,
    TOP_LIMIT,
  );
}

/**
 * Get IMDb ID from TMDB.
 */
async function getExternalIds(
  item,
) {
  try {
    const type =
      item.media_type;

    const data =
      await tmdbFetch(
        `/${type}/${item.id}/external_ids`,
      );

    return {
      imdbId:
        data.imdb_id ||
        null,
    };
  } catch (error) {
    console.warn(
      `⚠️ External IDs unavailable for ${item.id}`,
      error,
    );

    return {
      imdbId: null,
    };
  }
}

/**
 * Determine translated display title.
 */
function getTitle(
  item,
) {
  if (
    item.media_type ===
    "movie"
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
 * Determine original title.
 */
function getOriginalTitle(
  item,
) {
  if (
    item.media_type ===
    "movie"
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
 * Year.
 */
function getYear(
  item,
) {
  const date =
    item.media_type ===
    "movie"
      ? item.release_date
      : item.first_air_date;

  if (
    typeof date ===
      "string" &&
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
 * Media label.
 */
function getMediaLabel(
  item,
) {
  return (
    item.media_type ===
    "movie"
      ? "🎬 Filme"
      : "📺 Série"
  );
}

/**
 * TMDB score.
 */
function formatRating(
  voteAverage,
) {
  if (
    typeof voteAverage !==
      "number" ||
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
 */
function buildEmbed(
  item,
  position,
  imdbId,
) {
  const title =
    getTitle(item);

  const originalTitle =
    getOriginalTitle(
      item,
    );

  const year =
    getYear(item);

  const mediaLabel =
    getMediaLabel(
      item,
    );

  const tmdbUrl =
    item.media_type ===
    "movie"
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
      .setAuthor({
        name:
          `🔥 #${position} mais popular da semana`,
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
   * Show original title only when useful.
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
   * Short synopsis.
   */
  if (
    item.overview
  ) {
    const overview =
      item.overview.length >
      700
        ? item.overview.slice(
            0,
            697,
          ) + "..."
        : item.overview;

    embed.setDescription(
      overview,
    );
  }

  /**
   * Poster.
   */
  if (
    item.poster_path
  ) {
    embed.setThumbnail(
      `${TMDB_IMAGE_BASE}${item.poster_path}`,
    );
  }

  /**
   * Useful links.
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
 * Discord posting.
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

    const external =
      await getExternalIds(
        item,
      );

    const embed =
      buildEmbed(
        item,
        i + 1,
        external.imdbId,
      );

    embeds.push(
      embed.toJSON(),
    );

    /**
     * Small delay between TMDB requests.
     */
    await new Promise(
      (resolve) =>
        setTimeout(
          resolve,
          100,
        ),
    );
  }

  /**
   * Discord permits up to 10 embeds
   * in one message, exactly our target.
   */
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
