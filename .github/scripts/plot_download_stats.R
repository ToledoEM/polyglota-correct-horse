#!/usr/bin/env Rscript
# Draws two plots: the downloads over time, with the add-on images of both
# repositories summed, and the add-on downloads of both by architecture.

suppressPackageStartupMessages({
  library(ggplot2)
  library(xkcd)
  library(showtext)
})

args <- commandArgs(trailingOnly = TRUE)
if (length(args) < 4) stop("usage: plot_download_stats.R <in.csv> <lines.png> <arch.png> <font.ttf>")

font_add("xkcd", args[4])
showtext_auto()
showtext_opts(dpi = 150)

INK <- "#52514e"
NAMES <- c(
  "polyglota-correct-horse" = "Docker",
  "polyglota-correct-horse-addon" = "Home Assistant",
  "polyglota_correct_horse-amd64" = "Home Assistant",
  "polyglota_correct_horse-aarch64" = "Home Assistant"
)
ARCHES <- c(
  "polyglota-correct-horse-addon-amd64" = "amd64",
  "polyglota-correct-horse-addon-aarch64" = "aarch64",
  "polyglota_correct_horse-amd64" = "amd64",
  "polyglota_correct_horse-aarch64" = "aarch64"
)
COLOURS <- c("Docker" = "#2a78d6", "Home Assistant" = "#eb6834")

STYLE <- list(
  theme_xkcd(),
  theme(
    text = element_text(family = "xkcd", size = 14, colour = INK),
    axis.line = element_line(colour = INK),
    plot.caption = element_text(size = 10)
  )
)

images <- read.csv(args[1])
images$date <- as.Date(images$date)
images$name <- NAMES[images$image]
# The "-addon-<arch>" rows have no name: the "-addon" row already counts them.
d <- aggregate(downloads ~ date + name, images[!is.na(images$name), ], sum)
dates <- sort(unique(d$date))
# With one date there is no line yet, so leave a week of room.
span <- max(as.numeric(diff(range(dates))), 7)
top <- max(d$downloads)

# Labels of close lines would overlap: push the upper one up.
last <- d[d$date == max(dates), ]
last <- last[order(last$downloads), ]
last$y <- last$downloads
if (nrow(last) == 2) last$y[2] <- max(last$y[2], last$y[1] + top * 0.08)

plot <- ggplot(d, aes(x = date, y = downloads, colour = name)) +
  geom_line(linewidth = 1) +
  geom_point(size = 2.5) +
  geom_text(
    data = last, aes(y = y, label = paste(name, downloads)),
    hjust = 0, nudge_x = span * 0.03, family = "xkcd", size = 4.5
  ) +
  scale_colour_manual(values = COLOURS, guide = "none") +
  scale_x_date(
    limits = c(min(dates) - span * 0.05, max(dates) + span * 0.35),
    breaks = dates[unique(round(seq(1, length(dates), length.out = min(6, length(dates)))))],
    date_labels = "%d %b %Y"
  ) +
  scale_y_continuous(limits = c(0, top * 1.15)) +
  labs(
    title = "Image downloads", x = NULL, y = NULL,
    caption = paste("Total GHCR downloads as of", max(dates))
  ) +
  STYLE

ggsave(args[2], plot, width = 10, height = 5.5, dpi = 150, bg = "white")

arch <- images[images$image %in% names(ARCHES), ]
if (nrow(arch) > 0) {
  latest <- max(arch$date)
  arch <- arch[arch$date == latest, ]
  arch$arch <- factor(ARCHES[arch$image], levels = c("amd64", "aarch64"))
  arch <- aggregate(downloads ~ arch, arch, sum)
  bars <- ggplot(arch, aes(x = arch, y = downloads)) +
    geom_col(width = 0.5, fill = COLOURS[["Home Assistant"]]) +
    geom_text(aes(label = downloads), vjust = -0.5, family = "xkcd", size = 4.5, colour = INK) +
    scale_y_continuous(
      limits = c(0, max(arch$downloads, 1) * 1.15),
      breaks = function(range) unique(floor(pretty(range)))
    ) +
    labs(
      title = "Home Assistant downloads by architecture", x = NULL, y = NULL,
      caption = paste("Add-on images of both repositories, total as of", latest)
    ) +
    STYLE
  ggsave(args[3], bars, width = 10, height = 5.5, dpi = 150, bg = "white")
}
