import pandas as pd


def summarize_object_distribution(rows):
    if not rows:
        return []
    frame = pd.DataFrame(rows)
    if "object_type" not in frame:
        return []
    return (
        frame.groupby("object_type")
        .size()
        .rename("count")
        .reset_index()
        .to_dict("records")
    )
