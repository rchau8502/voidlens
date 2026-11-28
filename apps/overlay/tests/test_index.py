from voidlens_overlay.index import Item, ItemIndex, normalize_name, score_item

ITEMS = [
    Item("mesa_prime_set", "Mesa Prime 一套", "Mesa Prime Set", "/Lotus/Types/Recipes/WarframeRecipes/MesaPrime"),
    Item(
        "mesa_prime_chassis_blueprint",
        "Mesa Prime 机体 蓝图",
        "Mesa Prime Chassis Blueprint",
        "/Lotus/Types/Recipes/WarframeRecipes/MesaPrimeChassis",
    ),
    Item("axi_a1_relic", "后纪 A1 遗物", "Axi A1 Relic", "/Lotus/Types/Game/Projections/T4VoidProjectionA"),
    Item("forma_blueprint", "Forma 蓝图", "Forma Blueprint"),
]


def test_normalize_strips_case_space_and_separators():
    assert normalize_name("Mesa Prime 机体·蓝图") == normalize_name("mesa prime 机体蓝图")
    assert normalize_name("Mesa-Prime_Set") == "mesaprimeset"


def test_exact_match_scores_100():
    index = ItemIndex(ITEMS)
    item = index.search("Mesa Prime 机体 蓝图")[0]
    assert item.slug == "mesa_prime_chassis_blueprint"
    assert score_item(item, normalize_name("Mesa Prime 机体 蓝图")) == 100


def test_chinese_prefix_ranks_above_contains():
    index = ItemIndex(ITEMS)
    results = index.search("Mesa Prime")
    assert results[0].slug in ("mesa_prime_set", "mesa_prime_chassis_blueprint")
    assert len(results) == 2


def test_search_matches_slug_and_ignores_unknown():
    index = ItemIndex(ITEMS)
    assert index.search("axi_a1")[0].slug == "axi_a1_relic"
    assert index.search("完全不存在的东西") == []


def test_search_tie_breaks_on_shorter_name():
    index = ItemIndex(
        [
            Item("a", "Mesa Prime 一套 豪华版", "Mesa Prime Set Deluxe"),
            Item("b", "Mesa Prime 一套", "Mesa Prime Set"),
        ]
    )
    assert index.search("Mesa Prime 一套")[0].slug == "b"
