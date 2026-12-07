"""species anatomy builders: species.get(name)() -> anat.Beast"""
import importlib


def get(name):
    return importlib.import_module('species.' + name).build
