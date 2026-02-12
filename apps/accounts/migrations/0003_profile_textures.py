from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0002_join_fields"),
    ]

    operations = [
        migrations.AddField(
            model_name="gameprofile",
            name="cape_url",
            field=models.URLField(blank=True, max_length=1024),
        ),
        migrations.AddField(
            model_name="gameprofile",
            name="skin_url",
            field=models.URLField(blank=True, max_length=1024),
        ),
    ]
