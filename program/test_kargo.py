import pytest
from kargo import Eslestirici, Kargo
import numpy as np
E = Eslestirici()

@pytest.mark.parametrize("yazi,bolge", [
    ("istanbul", "İstanbul"), ("Ismir", "İzmir"), ("Kocaen", "Kocaeli"), ("Diyarbakar", "Diyarbakır"),
    ("Van", "Van"), ("Vap", None), ("Konak", None), ("İzmit", None), ("Rocala", None), ("Merkez", None)])
def test_ad(yazi, bolge):
    assert E.ad(yazi) == bolge

def test_kisi_ve_sokak_adi_sayilmaz():
    assert E.oku(["Alıcı: Can Aydın", "Adres: Ankara Cad. No:5"]) == {}

def test_etiket():
    assert E.oku(["Adana", "Alıcı: Can Aydın", "Çukurova / Adana", "TR-ADN-667995"]) == {"Adana": 3}

def test_81_il_kendini_bulur():
    assert len(E.bolgeler) == 81 and all(E.ad(b) == b for b in E.bolgeler)

def test_celiskide_yesil_yanmaz():
    k = Kargo(dict(q=np.zeros((4, 2)), c=np.zeros(2), alan=1), np.zeros(2))
    k.oy({"Adana": 2}); assert k.bolge is None
    k.oy({"Adana": 2}); assert k.bolge == "Adana"
    k.oy({"Mersin": 3}); assert k.bolge is None
