# Python example provider

This small provider demonstrates the [Xray executable contract](../../../PROTOCOL.md) with the Python standard library. It is an example for provider authors. It covers top-level synchronous functions, simple comparisons, if/else, returns and direct calls between functions in the same module. It labels a function named `main` as a command. It does not import the analyzed application.

Run the following from the root of `xray-core` with Python 3.10+ and the core build prerequisites.

```bash
./build.sh --with-provider examples/providers/python
build/xray scan --provider python examples/providers/python/sample shipping.json
build/xray render shipping.json shipping.html
```

Open the report and choose **Run scenario**. The [example rule](sample/shipping.py) returns 5 when `total` is 49 and 0 when it is 50. Try editing the threshold and comparing the resulting snapshots.

The [implementation](xray-provider-python) deliberately keeps name resolution local. Imports, methods, decorators, reassignment, higher-order calls and Python-specific runtime behavior are outside the example's scope. Use the [provider tests](../../../tests/test_providers.py) to see how to test the CLI, diff and viewer together.
