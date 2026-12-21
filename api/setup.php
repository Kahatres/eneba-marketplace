<?php
require __DIR__ . "/db.php";
$db = connect();
$db->beginTransaction();
$db->exec("CREATE TABLE IF NOT EXISTS request_limits (
 bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS request_limits_expiry ON request_limits(expires);
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY, title TEXT NOT NULL, platform TEXT NOT NULL, region TEXT NOT NULL,
 genre TEXT NOT NULL, description TEXT NOT NULL, retail INTEGER NOT NULL, popularity INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sellers (id INTEGER PRIMARY KEY, name TEXT UNIQUE, rating INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS offers (id INTEGER PRIMARY KEY, product INTEGER REFERENCES products(id),
 seller INTEGER REFERENCES sellers(id), cents INTEGER NOT NULL CHECK(cents>0), UNIQUE(product,seller));
CREATE TABLE IF NOT EXISTS banners (id INTEGER PRIMARY KEY, product INTEGER REFERENCES products(id), label TEXT, art TEXT);
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, buyer TEXT NOT NULL REFERENCES users(id),
 token TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(buyer,token));
CREATE TABLE IF NOT EXISTS items (purchase TEXT REFERENCES orders(id), offer INTEGER REFERENCES offers(id),
 cents INTEGER NOT NULL, code TEXT UNIQUE NOT NULL, PRIMARY KEY(purchase,offer));");
if (!$db->query("SELECT COUNT(*) FROM products")->fetchColumn()) {
    $games = [
        [
            1091500,
            "Cyberpunk 2077",
            "GOG",
            "GLOBAL",
            "RPG",
            "Build your reputation as a mercenary in Night City. Shape your playstyle with cyberware, stealth and high-stakes choices.",
            5999,
            1899,
        ],
        [
            1245620,
            "Elden Ring",
            "Steam",
            "EUROPE",
            "RPG",
            "Explore the Lands Between on horseback and uncover the secrets of its fallen demigods.",
            5999,
            2899,
        ],
        [
            1174180,
            "Red Dead Redemption 2",
            "Rockstar",
            "GLOBAL",
            "Adventure",
            "Ride with Arthur Morgan and his gang as the American frontier changes around them.",
            5999,
            1399,
        ],
        [
            1145360,
            "Hades",
            "Steam",
            "GLOBAL",
            "Action",
            "Escape the Underworld with help from the Olympians. Every attempt changes your weapons, powers and story.",
            2499,
            799,
        ],
        [
            1551360,
            "Forza Horizon 5",
            "Xbox",
            "EUROPE",
            "Racing",
            "Race across Mexico in a festival of road, dirt and cross-country events.",
            5999,
            2399,
        ],
        [
            1086940,
            "Baldur’s Gate 3",
            "Steam",
            "GLOBAL",
            "RPG",
            "Gather your party for a turn-based adventure through the Forgotten Realms.",
            5999,
            4269,
        ],
        [
            413150,
            "Stardew Valley",
            "Steam",
            "GLOBAL",
            "Simulation",
            "Restore an old farm and get to know the residents of Pelican Town.",
            1399,
            679,
        ],
        [
            1593500,
            "God of War",
            "Steam",
            "EUROPE",
            "Action",
            "Journey through Norse mythology with Kratos and Atreus.",
            4999,
            1649,
        ],
        [
            367520,
            "Hollow Knight",
            "Steam",
            "GLOBAL",
            "Adventure",
            "Map the winding caverns of Hallownest and discover its forgotten history.",
            1499,
            549,
        ],
        [
            1817070,
            "Marvel’s Spider-Man Remastered",
            "Steam",
            "EUROPE",
            "Action",
            "Swing across New York and protect the city as Peter Parker.",
            5999,
            2549,
        ],
        [
            2358720,
            "Black Myth: Wukong",
            "Steam",
            "GLOBAL",
            "Action",
            "Master staff combat and transformations on a journey inspired by Chinese mythology.",
            5999,
            3999,
        ],
        [
            570940,
            "Dark Souls Remastered",
            "Steam",
            "GLOBAL",
            "RPG",
            "Enter Lordran and learn the rhythms of each fight in a connected dark fantasy world.",
            3999,
            1799,
        ],
    ];
    $db->exec(
        "INSERT INTO sellers VALUES (1,'Pixel Supply',98),(2,'Key Planet',99),(3,'North Games',97)",
    );
    foreach ($games as $i => $game) {
        $base = array_pop($game);
        query($db, "INSERT INTO products VALUES (?,?,?,?,?,?,?,?)", [
            ...$game,
            100 - $i,
        ]);
        foreach ([0, 85, 210] as $n => $extra) {
            query($db, "INSERT INTO offers VALUES (?,?,?,?)", [
                $game[0] * 10 + $n,
                $game[0],
                1 + (($i + $n) % 3),
                $base + $extra,
            ]);
        }
    }
    $db->exec(
        "INSERT INTO banners VALUES (1,1091500,'Deal of the week','/art/hero.jpg')",
    );
}
$db->exec("INSERT INTO banners VALUES
(2,1245620,'Explore the Lands Between','/art/hero1245620.jpg'),
(3,1174180,'Western adventure','/art/hero1174180.jpg'),
(4,1551360,'Racing spotlight','/art/hero1551360.jpg'),
(5,1145360,'Indie spotlight','/art/hero1145360.jpg')
ON CONFLICT(id) DO NOTHING");
$db->commit();
