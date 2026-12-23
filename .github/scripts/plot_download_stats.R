#!/usr/bin/env Rscript
# Draws the downloads of each image over time.

suppressPackageStartupMessages({
  library(ggplot2)
  library(xkcd)
  library(showtext)
})

args <- commandArgs(trailingOnly = TRUE)
if (length(args) < 3) stop("usage: plot_download_stats.R <in.csv> <out.png> <font.ttf>")

font_add("xkcd", args[3])
showtext_auto()
showtext_opts(dpi = 150)

INK <- "#52514e"
NAMES <- c(
  "polyglota-correct-horse" = "Docker",
  "polyglota-correct-horse-addon" = "Home Assistant"
)
COLOURS <- c("Docker" = "#2a78d6", "Home Assistant" = "#eb6834")

d <- read.csv(args[1])
d$date <- as.Date(d$date)
d$name <- NAMES[d$image]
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
  theme_xkcd() +
  theme(
    text = element_text(family = "xkcd", size = 14, colour = INK),
    axis.line = element_line(colour = INK),
    plot.caption = element_text(size = 10)
  )

ggsave(args[2], plot, width = 10, height = 5.5, dpi = 150, bg = "white")
