<?php
function catalog(PDO $db): array
{
    return $db
        ->query(
            'SELECT p.*, (SELECT MIN(cents) FROM offers WHERE product=p.id) AS price
        FROM products p WHERE EXISTS (SELECT 1 FROM offers WHERE product=p.id) ORDER BY popularity DESC',
        )
        ->fetchAll();
}
function normalize(string $name): string
{
    return preg_replace("/[^a-z0-9]/", "", strtolower($name));
}
// Compare against a title fragment so a misspelled first word still matches.
function score(string $title, string $q): int
{
    $title = normalize($title);
    if ($title === $q) {
        return 0;
    }
    if (str_starts_with($title, $q)) {
        return 1;
    }
    if (str_contains($title, $q)) {
        return 2;
    }
    $len = strlen($q);
    $limit = $len < 4 ? 0 : ($len < 7 ? 1 : 2);
    for ($i = 0; $limit && $i <= strlen($title) - $len + $limit; $i++) {
        for ($size = $len - $limit; $size <= $len + $limit; $size++) {
            if (levenshtein(substr($title, $i, $size), $q) <= $limit) {
                return 3;
            }
        }
    }
    return 4;
}
function search(array $games, array $filters): array
{
    $raw = trim(substr((string) ($filters["q"] ?? ""), 0, 80));
    $q = normalize($raw);
    if ($raw !== "" && $q === "") {
        return [];
    }
    $terms = preg_split(
        "/[^a-z0-9]+/",
        strtolower($raw),
        -1,
        PREG_SPLIT_NO_EMPTY,
    );
    $matches = [];
    foreach ($games as $g) {
        foreach (["region", "platform", "genre"] as $key) {
            if (($filters[$key] ?? "") !== "" && $filters[$key] !== $g[$key]) {
                continue 2;
            }
        }
        if (
            ($filters["max"] ?? "") !== "" &&
            $g["price"] > round(100 * (float) $filters["max"])
        ) {
            continue;
        }
        $rank = score($g["title"], $q);
        // Preserve title ranking. Require every extra word to fit this listing.
        if ($rank === 4 && count($terms) > 1) {
            $titleHit = false;
            foreach ($terms as $term) {
                if ($term === "key" || $term === normalize($g["platform"])) {
                    continue;
                }
                if (score($g["title"], $term) === 4) {
                    continue 2;
                }
                $titleHit = true;
            }
            if ($titleHit) {
                $rank = 3;
            }
        }
        if ($rank < 4) {
            $matches[] = [$rank, $g];
        }
    }
    usort(
        $matches,
        fn($a, $b) => match ($filters["sort"] ?? "") {
            "title" => strcasecmp($a[1]["title"], $b[1]["title"]),
            "low" => $a[1]["price"] <=> $b[1]["price"],
            "high" => $b[1]["price"] <=> $a[1]["price"],
            default => $a[0] <=> $b[0],
        },
    );
    return array_column($matches, 1);
}
