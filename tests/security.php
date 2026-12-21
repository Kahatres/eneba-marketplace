<?php
require __DIR__ . "/../api/db.php";
require __DIR__ . "/../api/security.php";
function check(bool $valid): void
{
    if (!$valid) throw new RuntimeException("Security invariant failed");
}
$now = 100000;
$session = ["user" => ["id" => "demo"], "started" => $now, "last" => $now];
check(!expiredSession($session, $now + 1799));
check(expiredSession($session, $now + 1800));
$session["last"] = $now + 28799;
check(expiredSession($session, $now + 28800));
check(expiredSession(["user" => []], $now));
check(!expiredSession([], $now));

$db = connect();
$db->beginTransaction();
foreach (["login", "register", "checkout"] as $action) {
    $scope = $action . ":test";
    check(takeSlot($db, $scope, "example", 2, $now) === 0);
    check(takeSlot($db, $scope, "example", 2, $now + 1) === 0);
    check(takeSlot($db, $scope, "example", 2, $now + 2) === 58);
    check(takeSlot($db, $scope, "other", 2, $now + 2) === 0);
    check(takeSlot($db, $scope, "example", 2, $now + 60) === 0);
}
$db->rollBack();
echo "PASS: idle and absolute expiry, rate isolation and reset\n";
